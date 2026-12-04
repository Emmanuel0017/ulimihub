import {
  BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { assertNotFuture, toDateOnly } from '../common/dates';
import { VoidRecordDto } from '../common/void-record.dto';
import { FarmAccessService } from '../farms/farm-access.service';
import { FarmRefsService } from '../farms/farm-refs.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateHarvestDto, ListHarvestsQueryDto } from './dto';

@Injectable()
export class HarvestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: FarmAccessService,
    private readonly refs: FarmRefsService,
  ) {}

  create(t: TenantContext, dto: CreateHarvestDto, ip?: string) {
    const date = toDateOnly(dto.harvestDate);
    assertNotFuture(date, 'harvestDate');
    const id = dto.id ?? randomUUID();

    return this.prisma.withContext(t, async (tx) => {
      if (dto.id) {
        const existing = await tx.harvest.findUnique({ where: { id } });
        if (existing) {
          await this.access.require(tx, t, existing.farmId, 'WORK');
          return this.maskMoney(tx, t, [existing]).then((r) => r[0]);
        }
      }

      const found = await tx.plantingCycle.findUnique({
        where: { id: dto.plantingCycleId },
        include: { plot: true },
      });
      if (!found) throw new BadRequestException('Unknown planting cycle');

      const { cycle } = await this.refs.resolve(
        tx, t, { farmId: found.plot.farmId, plantingCycleId: found.id }, 'WORK',
      );
      if (!cycle || (cycle.status !== 'ACTIVE' && cycle.status !== 'HARVESTED')) {
        throw new BadRequestException('Harvests can only be recorded on ACTIVE or HARVESTED cycles');
      }
      if (cycle.plantingDate && date < cycle.plantingDate) {
        throw new BadRequestException('harvestDate is before the planting date');
      }
      if (dto.revenueAmount != null) {
        if (!(await this.access.has(tx, t, cycle.plot.farmId, 'MANAGE'))) {
          throw new ForbiddenException('Recording revenue requires MANAGE access on the farm');
        }
      }

      const row = await tx.harvest.create({
        data: {
          id,
          organisationId: t.orgId,
          farmId: cycle.plot.farmId,
          plotId: cycle.plotId,
          plantingCycleId: cycle.id,
          harvestDate: date,
          quantityKg: dto.quantityKg,
          grade: dto.grade,
          revenueAmount: dto.revenueAmount,
          currency: dto.currency ?? 'MWK',
          notes: dto.notes,
          recordedById: t.userId,
        },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'harvest.create',
        entityType: 'harvest',
        entityId: id,
        metadata: { plantingCycleId: cycle.id, quantityKg: dto.quantityKg },
        ipAddress: ip,
      });
      return row;
    });
  }

  list(t: TenantContext, farmId: string, q: ListHarvestsQueryDto) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'VIEW');
      const rows = await tx.harvest.findMany({
        where: {
          farmId,
          plantingCycleId: q.plantingCycleId,
          voidedAt: q.includeVoided ? undefined : null,
          harvestDate: {
            gte: q.from ? toDateOnly(q.from) : undefined,
            lte: q.to ? toDateOnly(q.to) : undefined,
          },
        },
        orderBy: [{ harvestDate: 'desc' }, { createdAt: 'desc' }],
        take: q.limit,
        skip: q.offset,
      });
      return this.maskMoney(tx, t, rows);
    });
  }

  void(t: TenantContext, id: string, dto: VoidRecordDto, ip?: string) {
    return this.prisma.withContext(t, async (tx) => {
      const row = await tx.harvest.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Harvest not found');
      await this.access.require(
        tx, t, row.farmId, row.recordedById === t.userId ? 'WORK' : 'MANAGE',
      );

      const res = await tx.harvest.updateMany({
        where: { id, voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedById: t.userId,
          voidReason: dto.reason.trim(),
          version: { increment: 1 },
        },
      });
      if (res.count === 0) throw new ConflictException('Harvest is already voided');

      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'harvest.void',
        entityType: 'harvest',
        entityId: id,
        metadata: { reason: dto.reason.trim() },
        ipAddress: ip,
      });
      const fresh = await tx.harvest.findUniqueOrThrow({ where: { id } });
      return (await this.maskMoney(tx, t, [fresh]))[0];
    });
  }

  /** Workers with only WORK access never see revenue figures. */
  private async maskMoney<T extends { farmId: string; revenueAmount: unknown }>(
    tx: Parameters<FarmAccessService['has']>[0],
    t: TenantContext,
    rows: T[],
  ): Promise<T[]> {
    if (rows.length === 0) return rows;
    if (await this.access.has(tx, t, rows[0].farmId, 'MANAGE')) return rows;
    return rows.map((r) => ({ ...r, revenueAmount: null }));
  }
}