import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PlantingCycleStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { FarmAccessService } from '../farms/farm-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePlantingCycleDto, ListCyclesQueryDto, TransitionCycleDto } from './dto';

const NEXT: Record<PlantingCycleStatus, PlantingCycleStatus[]> = {
  PLANNED: ['ACTIVE', 'ABANDONED'],
  ACTIVE: ['HARVESTED', 'ABANDONED'],
  HARVESTED: [],
  ABANDONED: [],
};

const include = {
  crop: { select: { id: true, name: true } },
  plot: { select: { id: true, name: true, farmId: true } },
} as const;

@Injectable()
export class PlantingCyclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: FarmAccessService,
  ) {}

  list(t: TenantContext, q: ListCyclesQueryDto) {
    return this.prisma.withContext(t, (tx) =>
      tx.plantingCycle.findMany({
        where: {
          plotId: q.plotId,
          season: q.season,
          status: q.status,
          plot: {
            ...(q.farmId ? { farmId: q.farmId } : {}),
            // Non-admins only see cycles on farms they have been granted.
            ...(t.role === 'ORG_ADMIN' ? {} : { farm: { access: { some: { userId: t.userId } } } }),
          },
        },
        include,
        orderBy: [{ season: 'desc' }, { createdAt: 'desc' }],
        take: q.limit,
        skip: q.offset,
      }),
    );
  }

  create(t: TenantContext, dto: CreatePlantingCycleDto, ip?: string) {
    const id = dto.id ?? randomUUID();

    return this.prisma.withContext(t, async (tx) => {
      const plot = await tx.farmPlot.findUnique({ where: { id: dto.plotId } });
      if (!plot) throw new NotFoundException('Plot not found');
      if (plot.status !== 'ACTIVE') throw new BadRequestException('Plot is archived');
      await this.access.require(tx, t, plot.farmId, 'MANAGE');

      const crop = await tx.crop.findUnique({ where: { id: dto.cropId } });
      if (!crop || !crop.active) throw new BadRequestException('Unknown or inactive crop');

      const cycle = await tx.plantingCycle.create({
        data: {
          id,
          organisationId: t.orgId,
          plotId: dto.plotId,
          cropId: dto.cropId,
          season: dto.season,
          variety: dto.variety,
          plannedPlantingDate: dto.plannedPlantingDate ? new Date(dto.plannedPlantingDate) : undefined,
          expectedHarvestDate: dto.expectedHarvestDate ? new Date(dto.expectedHarvestDate) : undefined,
          areaPlantedHa: dto.areaPlantedHa,
          notes: dto.notes,
          createdById: t.userId,
        },
        include,
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'planting_cycle.create',
        entityType: 'planting_cycle',
        entityId: id,
        metadata: { plotId: dto.plotId, crop: crop.name, season: dto.season },
        ipAddress: ip,
      });
      return cycle;
    });
  }

  /** Explicit state machine: PLANNED -> ACTIVE -> HARVESTED, abandon from either open state. */
  transition(t: TenantContext, id: string, dto: TransitionCycleDto, ip?: string) {
    return this.prisma.withContext(t, async (tx) => {
      const cycle = await tx.plantingCycle.findUnique({ where: { id }, include });
      if (!cycle) throw new NotFoundException('Planting cycle not found');
      await this.access.require(tx, t, cycle.plot.farmId, 'WORK');

      if (!NEXT[cycle.status].includes(dto.to)) {
        throw new BadRequestException(`Cannot move a ${cycle.status} cycle to ${dto.to}`);
      }

      const today = new Date(new Date().toISOString().slice(0, 10));
      const when = dto.date ? new Date(dto.date) : today;

      // Guarded on the status we read, so two concurrent transitions can't both win.
      const res = await tx.plantingCycle.updateMany({
        where: { id, status: cycle.status },
        data: {
          status: dto.to,
          ...(dto.to === 'ACTIVE' ? { plantingDate: when } : { endedOn: when }),
          version: { increment: 1 },
        },
      });
      if (res.count === 0) throw new ConflictException('Cycle changed state. Reload and retry.');

      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'planting_cycle.transition',
        entityType: 'planting_cycle',
        entityId: id,
        metadata: { from: cycle.status, to: dto.to },
        ipAddress: ip,
      });
      return tx.plantingCycle.findUniqueOrThrow({ where: { id }, include });
    });
  }
}