import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Farm, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { GeographyService } from '../geography/geography.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFarmDto, GrantFarmAccessDto, ListFarmsQueryDto, UpdateFarmDto } from './dto';
import { FarmAccessService } from './farm-access.service';

@Injectable()
export class FarmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly geo: GeographyService,
    private readonly access: FarmAccessService,
  ) {}

  async list(t: TenantContext, q: ListFarmsQueryDto) {
    return this.prisma.withContext(t, async (tx) => {
      const farms = await tx.farm.findMany({
        where: {
          ...(q.districtId ? { districtId: q.districtId } : {}),
          ...(t.role === 'ORG_ADMIN' ? {} : { access: { some: { userId: t.userId } } }),
        },
        orderBy: { name: 'asc' },
        take: q.limit,
        skip: q.offset,
      });
      return this.withLocations(tx, farms);
    });
  }

  async get(t: TenantContext, id: string) {
    return this.prisma.withContext(t, async (tx) => {
      const farm = await this.access.require(tx, t, id, 'VIEW');
      return (await this.withLocations(tx, [farm]))[0];
    });
  }

  async create(t: TenantContext, dto: CreateFarmDto, ip?: string) {
    this.checkCoords(dto.lat, dto.lng);
    const id = dto.id ?? randomUUID();

    return this.prisma.withContext(t, async (tx) => {
      const { districtId, taAreaId } = await this.geo.resolve(tx, dto);
      const farm = await tx.farm.create({
        data: {
          id,
          organisationId: t.orgId,
          name: dto.name.trim(),
          description: dto.description,
          areaHectares: dto.areaHectares,
          districtId,
          taAreaId,
          createdById: t.userId,
        },
      });
      if (dto.lat != null && dto.lng != null) await this.setLocation(tx, id, dto.lat, dto.lng);
      // The creator can always manage their own farm.
      await tx.farmAccess.create({
        data: { organisationId: t.orgId, farmId: id, userId: t.userId, level: 'MANAGE' },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'farm.create',
        entityType: 'farm',
        entityId: id,
        metadata: { name: farm.name },
        ipAddress: ip,
      });
      return (await this.withLocations(tx, [farm]))[0];
    });
  }

  async update(t: TenantContext, id: string, dto: UpdateFarmDto, ip?: string) {
    this.checkCoords(dto.lat, dto.lng);

    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, id, 'MANAGE');

      let geoData: { districtId?: string | null; taAreaId?: string | null } = {};
      if (dto.districtId !== undefined || dto.taAreaId !== undefined) {
        geoData = await this.geo.resolve(tx, {
          districtId: dto.districtId,
          taAreaId: dto.taAreaId,
        });
      }

      const res = await tx.farm.updateMany({
        where: { id, ...(dto.version ? { version: dto.version } : {}) },
        data: {
          name: dto.name?.trim(),
          description: dto.description,
          areaHectares: dto.areaHectares,
          status: dto.status,
          ...geoData,
          version: { increment: 1 },
        },
      });
      if (res.count === 0) {
        throw new ConflictException('Farm was modified by someone else. Reload and retry.');
      }
      if (dto.lat != null && dto.lng != null) await this.setLocation(tx, id, dto.lat, dto.lng);

      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'farm.update',
        entityType: 'farm',
        entityId: id,
        metadata: { fields: Object.keys(dto).filter((k) => k !== 'version') },
        ipAddress: ip,
      });
      const farm = await tx.farm.findUniqueOrThrow({ where: { id } });
      return (await this.withLocations(tx, [farm]))[0];
    });
  }

  // ---------- access management ----------

  async listAccess(t: TenantContext, farmId: string) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'MANAGE');
      return tx.farmAccess.findMany({
        where: { farmId },
        select: {
          userId: true,
          level: true,
          user: { select: { email: true, fullName: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
    });
  }

  async grantAccess(t: TenantContext, farmId: string, dto: GrantFarmAccessDto, ip?: string) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'MANAGE');

      const member = await tx.membership.findUnique({
        where: { userId_organisationId: { userId: dto.userId, organisationId: t.orgId } },
        select: { status: true },
      });
      if (member?.status !== 'ACTIVE') {
        throw new BadRequestException('That user is not an active member of this organisation');
      }

      const grant = await tx.farmAccess.upsert({
        where: { farmId_userId: { farmId, userId: dto.userId } },
        update: { level: dto.level },
        create: { organisationId: t.orgId, farmId, userId: dto.userId, level: dto.level },
        select: { userId: true, level: true },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'farm.access_grant',
        entityType: 'farm',
        entityId: farmId,
        metadata: { userId: dto.userId, level: dto.level },
        ipAddress: ip,
      });
      return grant;
    });
  }

  async revokeAccess(t: TenantContext, farmId: string, userId: string, ip?: string) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'MANAGE');
      await tx.farmAccess.deleteMany({ where: { farmId, userId } });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'farm.access_revoke',
        entityType: 'farm',
        entityId: farmId,
        metadata: { userId },
        ipAddress: ip,
      });
    });
  }

  // ---------- helpers ----------

  private checkCoords(lat?: number, lng?: number) {
    if ((lat == null) !== (lng == null)) {
      throw new BadRequestException('lat and lng must be provided together');
    }
  }

  private async setLocation(tx: Prisma.TransactionClient, id: string, lat: number, lng: number) {
    await tx.$executeRaw`
      UPDATE farms SET location = ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)
      WHERE id = ${id}::uuid`;
  }

  /** Prisma can't read geometry columns, so attach coordinates with one raw query. */
  private async withLocations(tx: Prisma.TransactionClient, farms: Farm[]) {
    if (farms.length === 0) return [];
    const ids = farms.map((f) => f.id);
    const rows = await tx.$queryRaw<{ id: string; lat: number | null; lng: number | null }[]>`
      SELECT id::text AS id, ST_Y(location) AS lat, ST_X(location) AS lng
      FROM farms WHERE id = ANY(${ids}::uuid[])`;
    const byId = new Map(rows.map((r) => [r.id, r]));
    return farms.map((f) => {
      const r = byId.get(f.id);
      return { ...f, location: r && r.lat != null ? { lat: r.lat, lng: r.lng } : null };
    });
  }
}