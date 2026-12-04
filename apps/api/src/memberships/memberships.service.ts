import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { PageQueryDto } from '../common/page-query.dto';
import { randomToken, sha256 } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInvitationDto, UpdateMembershipDto } from './dto';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listMembers(t: TenantContext, q: PageQueryDto) {
    return this.prisma.withContext(t, (tx) =>
      tx.membership.findMany({
        where: { organisationId: t.orgId },
        select: {
          id: true,
          role: true,
          status: true,
          createdAt: true,
          user: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: q.limit,
        skip: q.offset,
      }),
    );
  }

  /**
   * Returns the raw token once. Until the notifications module exists, the inviter
   * shares it manually; only its hash is stored.
   */
  async invite(t: TenantContext, dto: CreateInvitationDto, ip?: string) {
    const token = randomToken(32);

    return this.prisma.withContext(t, async (tx) => {
      const existingUser = await tx.user.findUnique({
        where: { email: dto.email },
        select: { id: true },
      });
      if (existingUser) {
        const m = await tx.membership.findUnique({
          where: {
            userId_organisationId: { userId: existingUser.id, organisationId: t.orgId },
          },
          select: { status: true },
        });
        if (m?.status === 'ACTIVE') {
          throw new ConflictException('This person is already a member');
        }
      }

      const invitation = await tx.organisationInvitation.create({
        data: {
          organisationId: t.orgId,
          email: dto.email,
          role: dto.role,
          tokenHash: sha256(token),
          invitedById: t.userId,
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'invitation.create',
        entityType: 'invitation',
        entityId: invitation.id,
        metadata: { email: dto.email, role: dto.role },
        ipAddress: ip,
      });
      return { id: invitation.id, email: dto.email, role: dto.role, expiresAt: invitation.expiresAt, token };
    });
  }

  async update(t: TenantContext, membershipId: string, dto: UpdateMembershipDto, ip?: string) {
    if (!dto.role && !dto.status) throw new BadRequestException('Nothing to update');

    return this.prisma.withContext(t, async (tx) => {
      const m = await tx.membership.findFirst({
        where: { id: membershipId, organisationId: t.orgId },
      });
      if (!m) throw new NotFoundException('Membership not found');

      const nextRole = dto.role ?? m.role;
      const nextStatus = dto.status ?? m.status;

      const losesAdmin =
        m.role === 'ORG_ADMIN' &&
        m.status === 'ACTIVE' &&
        (nextRole !== 'ORG_ADMIN' || nextStatus !== 'ACTIVE');
      if (losesAdmin) {
        const others = await tx.membership.count({
          where: {
            organisationId: t.orgId,
            role: 'ORG_ADMIN',
            status: 'ACTIVE',
            id: { not: m.id },
          },
        });
        if (others === 0) {
          throw new BadRequestException('An organisation must keep at least one active ORG_ADMIN');
        }
      }

      const updated = await tx.membership.update({
        where: { id: m.id },
        data: { role: nextRole, status: nextStatus, version: { increment: 1 } },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'membership.update',
        entityType: 'membership',
        entityId: m.id,
        metadata: { from: { role: m.role, status: m.status }, to: { role: nextRole, status: nextStatus } },
        ipAddress: ip,
      });
      return updated;
    });
  }

  /**
   * Authorised by the token hash (RLS: app.invite_token_hash), not by an org context.
   * The org context is only set after the invitation is validated.
   */
  async accept(userId: string, token: string, ip?: string) {
    const tokenHash = sha256(token);

    return this.prisma.withContext({ userId, inviteTokenHash: tokenHash }, async (tx) => {
      const inv = await tx.organisationInvitation.findUnique({ where: { tokenHash } });
      if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt < new Date()) {
        throw new BadRequestException('Invitation is invalid or expired');
      }

      const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
      if (!user || user.email !== inv.email) {
        throw new ForbiddenException('This invitation was issued to a different email address');
      }

      await PrismaService.applyContext(tx, {
        userId,
        orgId: inv.organisationId,
        inviteTokenHash: tokenHash,
      });

      const org = await tx.organisation.findUnique({
        where: { id: inv.organisationId },
        select: { status: true },
      });
      if (org?.status !== 'ACTIVE') throw new BadRequestException('Organisation is not active');

      const existing = await tx.membership.findUnique({
        where: { userId_organisationId: { userId, organisationId: inv.organisationId } },
      });
      if (existing?.status === 'ACTIVE') throw new ConflictException('Already a member');

      const membership = existing
        ? await tx.membership.update({
            where: { id: existing.id },
            data: { role: inv.role, status: 'ACTIVE', version: { increment: 1 } },
          })
        : await tx.membership.create({
            data: { userId, organisationId: inv.organisationId, role: inv.role },
          });

      await tx.organisationInvitation.update({
        where: { id: inv.id },
        data: { acceptedAt: new Date() },
      });
      await this.audit.recordTx(tx, {
        organisationId: inv.organisationId,
        actorUserId: userId,
        action: 'invitation.accept',
        entityType: 'membership',
        entityId: membership.id,
        metadata: { role: inv.role },
        ipAddress: ip,
      });
      return { membershipId: membership.id, organisationId: inv.organisationId, role: membership.role };
    });
  }
}