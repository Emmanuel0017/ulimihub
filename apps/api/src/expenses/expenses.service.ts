import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../auth/auth.types';
import { assertNotFuture, toDateOnly } from '../common/dates';
import { VoidRecordDto } from '../common/void-record.dto';
import { FarmAccessService } from '../farms/farm-access.service';
import { FarmRefsService } from '../farms/farm-refs.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto, ListExpensesQueryDto } from './dto';

/** Everything financial needs MANAGE access on the farm (or ORG_ADMIN). */
@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: FarmAccessService,
    private readonly refs: FarmRefsService,
  ) {}

  create(t: TenantContext, dto: CreateExpenseDto, ip?: string) {
    const date = toDateOnly(dto.expenseDate);
    assertNotFuture(date, 'expenseDate');
    const id = dto.id ?? randomUUID();

    return this.prisma.withContext(t, async (tx) => {
      if (dto.id) {
        const existing = await tx.expense.findUnique({ where: { id } });
        if (existing) {
          await this.access.require(tx, t, existing.farmId, 'MANAGE');
          return existing;
        }
      }

      const { plot, cycle } = await this.refs.resolve(tx, t, dto, 'MANAGE');
      const row = await tx.expense.create({
        data: {
          id,
          organisationId: t.orgId,
          farmId: dto.farmId,
          plotId: plot?.id,
          plantingCycleId: cycle?.id,
          category: dto.category,
          amount: dto.amount,
          currency: dto.currency ?? 'MWK',
          expenseDate: date,
          description: dto.description,
          recordedById: t.userId,
        },
      });
      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'expense.create',
        entityType: 'expense',
        entityId: id,
        metadata: { farmId: dto.farmId, category: dto.category, amount: dto.amount, currency: row.currency },
        ipAddress: ip,
      });
      return row;
    });
  }

  list(t: TenantContext, farmId: string, q: ListExpensesQueryDto) {
    return this.prisma.withContext(t, async (tx) => {
      await this.access.require(tx, t, farmId, 'MANAGE');
      return tx.expense.findMany({
        where: {
          farmId,
          plotId: q.plotId,
          plantingCycleId: q.plantingCycleId,
          category: q.category,
          voidedAt: q.includeVoided ? undefined : null,
          expenseDate: {
            gte: q.from ? toDateOnly(q.from) : undefined,
            lte: q.to ? toDateOnly(q.to) : undefined,
          },
        },
        orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
        take: q.limit,
        skip: q.offset,
      });
    });
  }

  void(t: TenantContext, id: string, dto: VoidRecordDto, ip?: string) {
    return this.prisma.withContext(t, async (tx) => {
      const row = await tx.expense.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Expense not found');
      await this.access.require(tx, t, row.farmId, 'MANAGE');

      const res = await tx.expense.updateMany({
        where: { id, voidedAt: null },
        data: {
          voidedAt: new Date(),
          voidedById: t.userId,
          voidReason: dto.reason.trim(),
          version: { increment: 1 },
        },
      });
      if (res.count === 0) throw new ConflictException('Expense is already voided');

      await this.audit.recordTx(tx, {
        organisationId: t.orgId,
        actorUserId: t.userId,
        action: 'expense.void',
        entityType: 'expense',
        entityId: id,
        metadata: { reason: dto.reason.trim() },
        ipAddress: ip,
      });
      return tx.expense.findUniqueOrThrow({ where: { id } });
    });
  }
}