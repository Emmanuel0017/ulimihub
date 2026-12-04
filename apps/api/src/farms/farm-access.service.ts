import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FarmAccessLevel, Prisma } from '@prisma/client';
import { TenantContext } from '../auth/auth.types';

const RANK: Record<FarmAccessLevel, number> = { VIEW: 1, WORK: 2, MANAGE: 3 };

@Injectable()
export class FarmAccessService {
  /**
   * Loads the farm (RLS already hides other organisations' farms) and checks the caller's
   * level. ORG_ADMIN has full access to every farm in the organisation; everyone else
   * needs an explicit farm_access row.
   */
  async require(
    tx: Prisma.TransactionClient,
    t: TenantContext,
    farmId: string,
    level: FarmAccessLevel,
  ) {
    const farm = await tx.farm.findUnique({ where: { id: farmId } });
    if (!farm) throw new NotFoundException('Farm not found');
    if (t.role === 'ORG_ADMIN') return farm;

    const grant = await tx.farmAccess.findUnique({
      where: { farmId_userId: { farmId, userId: t.userId } },
      select: { level: true },
    });
    if (!grant || RANK[grant.level] < RANK[level]) {
      throw new ForbiddenException('You do not have access to this farm');
    }
    return farm;
  }

  /** Non-throwing check, used to hide money fields from lower access levels. */
  async has(
    tx: Prisma.TransactionClient,
    t: TenantContext,
    farmId: string,
    level: FarmAccessLevel,
  ): Promise<boolean> {
    if (t.role === 'ORG_ADMIN') return true;
    const grant = await tx.farmAccess.findUnique({
      where: { farmId_userId: { farmId, userId: t.userId } },
      select: { level: true },
    });
    return !!grant && RANK[grant.level] >= RANK[level];
  }
}