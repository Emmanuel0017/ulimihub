import { BadRequestException, Injectable } from '@nestjs/common';
import { FarmAccessLevel, Prisma } from '@prisma/client';
import { TenantContext } from '../auth/auth.types';
import { FarmAccessService } from './farm-access.service';

/** Validates that farm / plot / planting cycle on a record all belong together. */
@Injectable()
export class FarmRefsService {
  constructor(private readonly access: FarmAccessService) {}

  async resolve(
    tx: Prisma.TransactionClient,
    t: TenantContext,
    input: { farmId: string; plotId?: string; plantingCycleId?: string },
    level: FarmAccessLevel,
  ) {
    const farm = await this.access.require(tx, t, input.farmId, level);
    if (farm.status !== 'ACTIVE') throw new BadRequestException('Farm is archived');

    let plot = null;
    let cycle = null;

    if (input.plantingCycleId) {
      cycle = await tx.plantingCycle.findUnique({
        where: { id: input.plantingCycleId },
        include: { plot: true },
      });
      if (!cycle || cycle.plot.farmId !== farm.id) {
        throw new BadRequestException('Planting cycle does not belong to this farm');
      }
      if (input.plotId && input.plotId !== cycle.plotId) {
        throw new BadRequestException('Plot does not match the planting cycle');
      }
      plot = cycle.plot;
    } else if (input.plotId) {
      plot = await tx.farmPlot.findUnique({ where: { id: input.plotId } });
      if (!plot || plot.farmId !== farm.id) {
        throw new BadRequestException('Plot does not belong to this farm');
      }
    }
    return { farm, plot, cycle };
  }

  async assertActiveMember(tx: Prisma.TransactionClient, orgId: string, userId: string) {
    const m = await tx.membership.findUnique({
      where: { userId_organisationId: { userId, organisationId: orgId } },
      select: { status: true },
    });
    if (m?.status !== 'ACTIVE') {
      throw new BadRequestException('That user is not an active member of this organisation');
    }
  }
}