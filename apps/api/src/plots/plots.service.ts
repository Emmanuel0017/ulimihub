import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FarmPlot, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { PageQueryDto } from '../common/page-query.dto';
import { FarmAccessService } from '../farms/farm-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePlotDto, UpdatePlotDto } from './dto';

@Injectable()
export class PlotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: FarmAccessService,
  ) {}

  list(t: TenantContext, farmId: string, q: PageQueryDto) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'VIEW');
      const plots = await tx.farmPlot.findMany({
        where: { farmId },
        orderBy: { name: 'asc' },
        take: q.limit,
        skip: q.offset,
      });
      return this.withBoundaries(tx, plots);
    });
  }

  create(t: TenantContext, farmId: string, dto: CreatePlotDto, ip?: string) {
    if (dto.boundary) this.checkPolygon(dto.boundary);
    const id = dto.id ?? randomUUID();

    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'MANAGE');
      const plot = await tx.farmPlot.create({
        data: {
          id,
          organisationId: t.orgId,
          farmId,
          name: dto.name.trim(),
          areaHectares: dto.areaHectares,
          soilType: dto.soilType,
          irrigated: dto.irrigated ?? false,
          notes: dto.notes,
        },
      });
      if (dto.boundary) {
        await this.setBoundary(tx, id, dto.boundary, dto.areaHectares == null);
      }
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'plot.create',
        entityType: 'plot',
        entityId: id,
        metadata: { farmId, name: plot.name },
        ipAddress: ip,
      });
      const fresh = await tx.farmPlot.findUniqueOrThrow({ where: { id } });
      return (await this.withBoundaries(tx, [fresh]))[0];
    });
  }

  update(t: TenantContext, plotId: string, dto: UpdatePlotDto, ip?: string) {
    if (dto.boundary) this.checkPolygon(dto.boundary);

    return this.prisma.withContext(t, async (tx) => {
      const plot = await tx.farmPlot.findUnique({ where: { id: plotId } });
      if (!plot) throw new NotFoundException('Plot not found');
      await this.access.require(tx, t, plot.farmId, 'MANAGE');

      const res = await tx.farmPlot.updateMany({
        where: { id: plotId, ...(dto.version ? { version: dto.version } : {}) },
        data: {
          name: dto.name?.trim(),
          areaHectares: dto.areaHectares,
          soilType: dto.soilType,
          irrigated: dto.irrigated,
          notes: dto.notes,
          status: dto.status,
          version: { increment: 1 },
        },
      });
      if (res.count === 0) {
        throw new ConflictException('Plot was modified by someone else. Reload and retry.');
      }
      if (dto.boundary) {
        await this.setBoundary(tx, plotId, dto.boundary, dto.areaHectares == null);
      }
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'plot.update',
        entityType: 'plot',
        entityId: plotId,
        metadata: { fields: Object.keys(dto).filter((k) => k !== 'version') },
        ipAddress: ip,
      });
      const fresh = await tx.farmPlot.findUniqueOrThrow({ where: { id: plotId } });
      return (await this.withBoundaries(tx, [fresh]))[0];
    });
  }

  // ---------- helpers ----------

  private checkPolygon(b: Record<string, unknown>) {
    if (b.type !== 'Polygon' || !Array.isArray(b.coordinates)) {
      throw new BadRequestException('boundary must be a GeoJSON Polygon');
    }
  }

  private async setBoundary(
    tx: Prisma.TransactionClient,
    id: string,
    boundary: Record<string, unknown>,
    computeArea: boolean,
  ) {
    const json = JSON.stringify(boundary);
    try {
      await tx.$executeRaw`
        UPDATE farm_plots SET boundary = ST_SetSRID(ST_GeomFromGeoJSON(${json}::text), 4326)
        WHERE id = ${id}::uuid`;
    } catch {
      throw new BadRequestException('Invalid GeoJSON polygon');
    }
    const [row] = await tx.$queryRaw<{ valid: boolean }[]>`
      SELECT ST_IsValid(boundary) AS valid FROM farm_plots WHERE id = ${id}::uuid`;
    if (!row?.valid) {
      throw new BadRequestException('Polygon is not valid (check for self-intersections)');
    }
    if (computeArea) {
      await tx.$executeRaw`
        UPDATE farm_plots
        SET area_hectares = ROUND((ST_Area(boundary::geography) / 10000.0)::numeric, 2)::float8
        WHERE id = ${id}::uuid`;
    }
  }

  private async withBoundaries(tx: Prisma.TransactionClient, plots: FarmPlot[]) {
    if (plots.length === 0) return [];
    const ids = plots.map((p) => p.id);
    const rows = await tx.$queryRaw<{ id: string; boundary: unknown }[]>`
      SELECT id::text AS id, ST_AsGeoJSON(boundary)::jsonb AS boundary
      FROM farm_plots WHERE id = ANY(${ids}::uuid[])`;
    const byId = new Map(rows.map((r) => [r.id, r.boundary]));
    return plots.map((p) => ({ ...p, boundary: byId.get(p.id) ?? null }));
  }
}