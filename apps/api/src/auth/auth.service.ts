import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { RequestMeta } from './auth.types';
import { LoginDto, RegisterDto } from './dto';
import { TokenService } from './token.service';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta): Promise<TokenPair> {
    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (exists) throw new ConflictException('An account with this email already exists');

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        fullName: dto.fullName.trim(),
        passwordHash: await argon2.hash(dto.password, { type: argon2.argon2id }),
      },
    });

    await this.audit.record({
      actorUserId: user.id,
      action: 'auth.register',
      entityType: 'user',
      entityId: user.id,
      ipAddress: meta.ip,
    });
    return this.issueTokens(user.id, user.isPlatformAdmin, randomUUID(), meta);
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<TokenPair> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    if (!user) {
      // Equalise timing so response time doesn't reveal whether the email exists.
      this.dummyHash ??= argon2.hash('timing-equaliser', { type: argon2.argon2id });
      await argon2.verify(await this.dummyHash, dto.password).catch(() => false);
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account temporarily locked. Try again later.');
    }

    const ok = await argon2.verify(user.passwordHash, dto.password).catch(() => false);
    if (!ok || user.status !== 'ACTIVE') {
      const failed = user.failedLoginCount + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: failed >= MAX_FAILED_LOGINS ? 0 : failed,
          lockedUntil:
            failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      await this.audit.record({
        actorUserId: user.id,
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: user.id,
        ipAddress: meta.ip,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    await this.audit.record({
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ipAddress: meta.ip,
    });
    return this.issueTokens(user.id, user.isPlatformAdmin, randomUUID(), meta);
  }

  /** Rotation with reuse detection: replaying an already-used token kills the whole session family. */
  async refresh(refreshToken: string, meta: RequestMeta): Promise<TokenPair> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.tokens.hashRefresh(refreshToken) },
      include: { user: { select: { id: true, status: true, isPlatformAdmin: true } } },
    });
    if (!row || row.expiresAt < new Date() || row.user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const newRaw = this.tokens.generateRefresh();
    const newId = randomUUID();

    const rotated = await this.prisma.$transaction(async (tx) => {
      // Atomic: only one caller can flip revokedAt from null.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: row.id, revokedAt: null },
        data: { revokedAt: new Date(), replacedById: newId },
      });
      if (claimed.count === 0) return false;
      await tx.refreshToken.create({
        data: {
          id: newId,
          userId: row.userId,
          familyId: row.familyId,
          tokenHash: this.tokens.hashRefresh(newRaw),
          expiresAt: new Date(Date.now() + this.tokens.refreshTtlMs),
          userAgent: meta.userAgent,
          ipAddress: meta.ip,
        },
      });
      return true;
    });

    if (!rotated) {
      await this.revokeFamily(row.familyId);
      await this.audit.record({
        actorUserId: row.userId,
        action: 'auth.refresh_reuse_detected',
        entityType: 'user',
        entityId: row.userId,
        ipAddress: meta.ip,
      });
      throw new UnauthorizedException('Invalid refresh token');
    }

    return {
      accessToken: await this.tokens.signAccess(row.userId, row.user.isPlatformAdmin),
      refreshToken: newRaw,
      tokenType: 'Bearer',
      expiresIn: this.tokens.accessTtlSeconds,
    };
  }

  async logout(refreshToken: string, meta: RequestMeta): Promise<void> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.tokens.hashRefresh(refreshToken) },
      select: { familyId: true, userId: true },
    });
    if (!row) return; // idempotent: never reveal whether a token existed
    await this.revokeFamily(row.familyId);
    await this.audit.record({
      actorUserId: row.userId,
      action: 'auth.logout',
      entityType: 'user',
      entityId: row.userId,
      ipAddress: meta.ip,
    });
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(
    userId: string,
    isPlatformAdmin: boolean,
    familyId: string,
    meta: RequestMeta,
  ): Promise<TokenPair> {
    const raw = this.tokens.generateRefresh();
    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: this.tokens.hashRefresh(raw),
        expiresAt: new Date(Date.now() + this.tokens.refreshTtlMs),
        userAgent: meta.userAgent,
        ipAddress: meta.ip,
      },
    });
    return {
      accessToken: await this.tokens.signAccess(userId, isPlatformAdmin),
      refreshToken: raw,
      tokenType: 'Bearer',
      expiresIn: this.tokens.accessTtlSeconds,
    };
  }
}