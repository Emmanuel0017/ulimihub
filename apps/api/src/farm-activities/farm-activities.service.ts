import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { assertNotFuture, toDateOnly } from '../common/dates';
import { VoidRecordDto } from '../common/void-record.dto';
import { FarmAccessService } from '../farms/farm-access.service';
import { FarmRefsService } from '../farms/farm-refs.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateActivityDto, ListActivitiesQueryDto } from './dto';

@Injectable()
export class FarmActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: FarmAccessService,
    private readonly refs: FarmRefsService,
  ) {}

  create(t: TenantContext, dto: CreateActivityDto, ip?: string) {
    if ((dto.quantity != null) !== (dto.unit != null)) {
      throw new BadRequestException('quantity and unit must be provided together');
    }
    const date = toDateOnly(dto.activityDate);
    assertNotFuture(date, 'activityDate');
    const id = dto.id ?? randomUUID();

    return this.prisma.withContext(t, async (tx) => {
      if (dto.id) {
        // Safe retry: the same client id returns the original record.
        const existing = await tx.farmActivity.findUnique({ where: { id } });
        if (existing) {
          await this.access.require(tx, t, existing.farmId, 'WORK');
          return existing;
        }
      }

      const { plot, cycle } = await this.refs.resolve(tx, t, dto, 'WORK');
      if (cycle?.status === 'ABANDONED') {
        throw new BadRequestException('Cannot record activities on an abandoned planting cycle');
      }
      if (dto.performedByUserId) {
        await this.refs.assertActiveMember(tx, t.orgId, dto.performedByUserId);
      }

      const row = await tx.farmActivity.create({
        data: {
          id,
          organisationId: t.orgId,
          farmId: dto.farmId,
          plotId: plot?.id,
          plantingCycleId: cycle?.id,
          type: dto.type,
          activityDate: date,
          description: dto.description,
          inputName: dto.inputName,
          quantity: dto.quantity,
          unit: dto.unit?.trim(),
          laborHours: dto.laborHours,
          performedByUserId: dto.performedByUserId,
          recordedById: t.userId,
        },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'activity.create',
        entityType: 'farm_activity',
        entityId: id,
        metadata: { farmId: dto.farmId, type: dto.type },
        ipAddress: ip,
      });
      return row;
    });
  }

  list(t: TenantContext, farmId: string, q: ListActivitiesQueryDto) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'VIEW');
      return tx.farmActivity.findMany({
        where: {
          farmId,
          plotId: q.plotId,
          plantingCycleId: q.plantingCycleId,
          type: q.type,
          voidedAt: q.includeVoided ? undefined : null,
          activityDate: {
            gte: q.from ? toDateOnly(q.from) : undefined,
            lte: q.to ? toDateOnly(q.to) : undefined,
          },
        },
        orderBy: [{ activityDate: 'desc' }, { createdAt: 'desc' }],
        take: q.limit,
        skip: q.offset,
      });
    });
  }

  /** The person who recorded it (WORK) or a farm manager can void. */
  void(t: TenantContext, id: string, dto: VoidRecordDto, ip?: string) {
    return this.prisma.withContext(t, async (tx) => {
      const row = await tx.farmActivity.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Activity not found');
      await this.access.require(
        tx, t, row.farmId, row.recordedById === t.userId ? 'WORK' : 'MANAGE',
      );

      const res = await tx.farmActivity.updateMany({
        where: { id, voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedById: t.userId,
          voidReason: dto.reason.trim(),
          version: { increment: 1 },
        },
      });
      if (res.count === 0) throw new ConflictException('Activity is already voided');

      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'activity.void',
        entityType: 'farm_activity',
        entityId: id,
        metadata: { reason: dto.reason.trim() },
        ipAddress: ip,
      });
      return tx.farmActivity.findUniqueOrThrow({ where: { id } });
    });
  }
}