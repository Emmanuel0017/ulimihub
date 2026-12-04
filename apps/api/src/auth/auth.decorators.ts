import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser, RequestWithCtx, TenantContext } from './auth.types';

export const IS_PUBLIC = 'isPublic';
export const PLATFORM_ADMIN_ONLY = 'platformAdminOnly';
export const ORG_ACCESS = 'orgAccess';

export interface OrgAccessOptions {
  /** 'param' reads req.params.id (for /organisations/:id/...), 'header' reads X-Organisation-Id. */
  from: 'param' | 'header';
  /** Allowed membership roles. Omit to allow any active member. */
  roles?: Role[];
}

/** Skips authentication entirely. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Requires the user's isPlatformAdmin flag. */
export const PlatformAdminOnly = () => SetMetadata(PLATFORM_ADMIN_ONLY, true);

/** Requires an ACTIVE membership in an ACTIVE organisation (and optionally one of `roles`). */
export const OrgAccess = (opts: OrgAccessOptions) => SetMetadata(ORG_ACCESS, opts);

export const CurrentUser = createParamDecorator((_d: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<RequestWithCtx>().user!;
});

/** Only valid on @OrgAccess() routes. */
export const Tenant = createParamDecorator((_d: unknown, ctx: ExecutionContext): TenantContext => {
  const req = ctx.switchToHttp().getRequest<RequestWithCtx>();
  return {
    userId: req.user!.id,
    isPlatformAdmin: req.user!.isPlatformAdmin,
    orgId: req.org!.id,
    role: req.org!.role,
  };
});