import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganisationDto, SetOrganisationStatusDto } from './dto';

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** RLS decides the result: members see their orgs, platform admins see all org records. */
  list(user: AuthUser) {
    return this.prisma.withContext(
      { userId: user.id, isPlatformAdmin: user.isPlatformAdmin },
      (tx) => tx.organisation.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
    );
  }

  /** New orgs wait for platform-admin approval; the creator becomes ORG_ADMIN. */
  async create(user: AuthUser, dto: CreateOrganisationDto, ip?: string) {
    const orgId = randomUUID(); // minted here so the RLS context can be set before the INSERT
    return this.prisma.withContext(
      { userId: user.id, orgId, isPlatformAdmin: user.isPlatformAdmin },
      async (tx) => {
        const org = await tx.organisation.create({
          data: {
            id: orgId,
            name: dto.name.trim(),
            type: dto.type,
            status: user.isPlatformAdmin ? 'ACTIVE' : 'PENDING_APPROVAL',
            createdById: user.id,
          },
        });
        await tx.membership.create({
          data: { userId: user.id, organisationId: orgId, role: 'ORG_ADMIN' },
        });
        await this.audit.recordTx(tx, {
          organisationId: orgId,
          actorUserId: user.id,
          action: 'org.create',
          entityType: 'organisation',
          entityId: orgId,
          metadata: { name: org.name, type: org.type, status: org.status },
          ipAddress: ip,
        });
        return org;
      },
    );
  }

  async setStatus(user: AuthUser, orgId: string, dto: SetOrganisationStatusDto, ip?: string) {
    return this.prisma.withContext(
      { userId: user.id, orgId, isPlatformAdmin: true },
      async (tx) => {
        const current = await tx.organisation.findUnique({ where: { id: orgId } });
        if (!current) throw new NotFoundException('Organisation not found');

        const org = await tx.organisation.update({
          where: { id: orgId },
          data: { status: dto.status, version: { increment: 1 } },
        });
        await this.audit.recordTx(tx, {
          organisationId: orgId,
          actorUserId: user.id,
          action: 'org.status_change',
          entityType: 'organisation',
          entityId: orgId,
          metadata: { from: current.status, to: dto.status },
          ipAddress: ip,
        });
        return org;
      },
    );
  }
}