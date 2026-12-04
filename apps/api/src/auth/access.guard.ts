import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { RequestWithCtx } from './auth.types';
import { IS_PUBLIC, ORG_ACCESS, OrgAccessOptions, PLATFORM_ADMIN_ONLY } from './auth.decorators';

/**
 * Global guard. Order: public? -> valid access token -> platform-admin check ->
 * org membership + role check. The org check hits the DB every time, so a revoked
 * membership takes effect immediately even though access tokens live 15 minutes.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<RequestWithCtx>();

    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Missing bearer token');

    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; pa?: boolean }>(token, {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
      });
      req.user = { id: payload.sub, isPlatformAdmin: payload.pa === true };
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (
      this.reflector.getAllAndOverride<boolean>(PLATFORM_ADMIN_ONLY, targets) &&
      !req.user.isPlatformAdmin
    ) {
      throw new ForbiddenException('Platform administrator access required');
    }

    const access = this.reflector.getAllAndOverride<OrgAccessOptions | undefined>(
      ORG_ACCESS,
      targets,
    );
    if (!access) return true;

    const raw = access.from === 'param' ? req.params.id : req.headers['x-organisation-id'];
    const orgId = Array.isArray(raw) ? raw[0] : raw;
    if (!orgId || !isUUID(orgId)) {
      throw new BadRequestException(
        access.from === 'param' ? 'Invalid organisation id' : 'X-Organisation-Id header required',
      );
    }

    const userId = req.user.id;
    const membership = await this.prisma.withContext({ userId }, (tx) =>
      tx.membership.findUnique({
        where: { userId_organisationId: { userId, organisationId: orgId } },
        select: { role: true, status: true, organisation: { select: { status: true } } },
      }),
    );

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('No active membership in this organisation');
    }
    if (membership.organisation.status !== 'ACTIVE') {
      throw new ForbiddenException('Organisation is not active');
    }
    if (access.roles && !access.roles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient role');
    }

    req.org = { id: orgId, role: membership.role };
    return true;
  }
}