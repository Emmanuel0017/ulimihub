import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext } from '../auth/auth.types';
import { FarmAccessService } from '../farms/farm-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProductionQueryDto, ProfitabilityQueryDto } from './dto';

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;
const dec = (v?: string | null): Dec => new D(v ?? 0);
const two = (v: Dec): string => v.toFixed(2);
const round1 = (n: number): number => Math.round(n * 10) / 10;

@Injectable()
export class FarmReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: FarmAccessService,
  ) {}

  /** Yield per planting cycle (voided harvests excluded) plus a per-crop roll-up. */
  productionSummary(t: TenantContext, farmId: string, q: ProductionQueryDto) {
    const season = q.season ?? null;
    const cropId = q.cropId ?? null;

    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'VIEW');

      const rows = await tx.$queryRaw<
        {
          cycleId: string; season: string; crop: string; plotId: string; plot: string;
          status: string; areaHa: number | null; harvestedKg: number; harvestCount: number;
        }[]
      >`
        SELECT pc.id::text AS "cycleId", pc.season, c.name AS crop,
               p.id::text AS "plotId", p.name AS plot, pc.status::text AS status,
               COALESCE(pc.area_planted_ha, p.area_hectares) AS "areaHa",
               COALESCE(SUM(h.quantity_kg) FILTER (WHERE h.voided_at IS NULL), 0)::float8 AS "harvestedKg",
               (COUNT(h.id) FILTER (WHERE h.voided_at IS NULL))::int AS "harvestCount"
        FROM planting_cycles pc
        JOIN farm_plots p ON p.id = pc.plot_id
        JOIN crops c ON c.id = pc.crop_id
        LEFT JOIN harvests h ON h.planting_cycle_id = pc.id
        WHERE p.farm_id = ${farmId}::uuid
          AND (${season}::text IS NULL OR pc.season = ${season}::text)
          AND (${cropId}::uuid IS NULL OR pc.crop_id = ${cropId}::uuid)
        GROUP BY pc.id, c.name, p.id, p.name, p.area_hectares
        ORDER BY pc.season DESC, c.name`;

      const cycles = rows.map((r) => ({
        ...r,
        yieldKgPerHa: r.areaHa && r.areaHa > 0 ? round1(r.harvestedKg / r.areaHa) : null,
      }));

      const byCrop = new Map<string, { crop: string; season: string; kg: number; ha: number }>();
      for (const r of rows) {
        const key = `${r.season}|${r.crop}`;
        const e = byCrop.get(key) ?? { crop: r.crop, season: r.season, kg: 0, ha: 0 };
        e.kg += r.harvestedKg;
        if (r.areaHa && r.harvestedKg > 0) e.ha += r.areaHa; // only count area that actually produced
        byCrop.set(key, e);
      }

      return {
        farmId,
        cycles,
        byCrop: [...byCrop.values()].map((e) => ({
          season: e.season,
          crop: e.crop,
          harvestedKg: round1(e.kg),
          areaHa: e.ha > 0 ? round1(e.ha) : null,
          yieldKgPerHa: e.ha > 0 ? round1(e.kg / e.ha) : null,
        })),
      };
    });
  }

  /**
   * Revenue vs costs, per currency (never mixed). Cycle margins use only costs linked to
   * that cycle; farm-level overheads are listed separately and included in the totals.
   */
  profitability(t: TenantContext, farmId: string, q: ProfitabilityQueryDto) {
    const from = q.from ? q.from.slice(0, 10) : null;
    const to = q.to ? q.to.slice(0, 10) : null;

    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'MANAGE');

      const revenue = await tx.$queryRaw<{ cycleId: string; currency: string; amount: string }[]>`
        SELECT planting_cycle_id::text AS "cycleId", currency::text AS currency,
               SUM(revenue_amount)::text AS amount
        FROM harvests
        WHERE farm_id = ${farmId}::uuid AND voided_at IS NULL AND revenue_amount IS NOT NULL
          AND (${from}::date IS NULL OR harvest_date >= ${from}::date)
          AND (${to}::date IS NULL OR harvest_date <= ${to}::date)
        GROUP BY planting_cycle_id, currency`;

      const costs = await tx.$queryRaw<{ cycleId: string | null; currency: string; amount: string }[]>`
        SELECT planting_cycle_id::text AS "cycleId", currency::text AS currency,
               SUM(amount)::text AS amount
        FROM expenses
        WHERE farm_id = ${farmId}::uuid AND voided_at IS NULL
          AND (${from}::date IS NULL OR expense_date >= ${from}::date)
          AND (${to}::date IS NULL OR expense_date <= ${to}::date)
        GROUP BY planting_cycle_id, currency`;

      const totals = new Map<string, { rev: Dec; cost: Dec }>();
      const perCycle = new Map<string, { cycleId: string; currency: string; rev: Dec; cost: Dec }>();
      const unallocated = new Map<string, Dec>();

      const total = (cur: string) => {
        const e = totals.get(cur) ?? { rev: dec(), cost: dec() };
        totals.set(cur, e);
        return e;
      };
      const cycle = (id: string, cur: string) => {
        const key = `${id}|${cur}`;
        const e = perCycle.get(key) ?? { cycleId: id, currency: cur, rev: dec(), cost: dec() };
        perCycle.set(key, e);
        return e;
      };

      for (const r of revenue) {
        total(r.currency).rev = total(r.currency).rev.plus(dec(r.amount));
        const c = cycle(r.cycleId, r.currency);
        c.rev = c.rev.plus(dec(r.amount));
      }
      for (const r of costs) {
        total(r.currency).cost = total(r.currency).cost.plus(dec(r.amount));
        if (r.cycleId) {
          const c = cycle(r.cycleId, r.currency);
          c.cost = c.cost.plus(dec(r.amount));
        } else {
          unallocated.set(r.currency, (unallocated.get(r.currency) ?? dec()).plus(dec(r.amount)));
        }
      }

      const meta = await tx.plantingCycle.findMany({
        where: { id: { in: [...new Set([...perCycle.values()].map((c) => c.cycleId))] } },
        select: { id: true, season: true, crop: { select: { name: true } }, plot: { select: { name: true } } },
      });
      const metaById = new Map(meta.map((m) => [m.id, m]));

      return {
        farmId,
        period: { from, to },
        totals: [...totals.entries()].map(([currency, v]) => ({
          currency,
          revenue: two(v.rev),
          costs: two(v.cost),
          margin: two(v.rev.minus(v.cost)),
        })),
        cycles: [...perCycle.values()]
          .map((c) => {
            const m = metaById.get(c.cycleId);
            return {
              cycleId: c.cycleId,
              season: m?.season ?? null,
              crop: m?.crop.name ?? null,
              plot: m?.plot.name ?? null,
              currency: c.currency,
              revenue: two(c.rev),
              directCosts: two(c.cost),
              margin: two(c.rev.minus(c.cost)),
            };
          })
          .sort((a, b) => (b.season ?? '').localeCompare(a.season ?? '')),
        unallocatedCosts: [...unallocated.entries()].map(([currency, v]) => ({
          currency,
          amount: two(v),
        })),
      };
    });
  }
}