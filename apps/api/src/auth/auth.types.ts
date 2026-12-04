import { Role } from '@prisma/client';
import { Request } from 'express';

export interface AuthUser {
  id: string;
  isPlatformAdmin: boolean;
}

/** Available on routes protected by @OrgAccess(): org + role already verified. */
export interface TenantContext {
  userId: string;
  isPlatformAdmin: boolean;
  orgId: string;
  role: Role;
}

export interface RequestWithCtx extends Request {
  user?: AuthUser;
  org?: { id: string; role: Role };
}

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}