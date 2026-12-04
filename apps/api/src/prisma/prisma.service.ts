import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/** Values the RLS policies read via current_setting(). Empty = not set. */
export interface DbContext {
  userId?: string;
  orgId?: string;
  isPlatformAdmin?: boolean;
  inviteTokenHash?: string;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Runs `fn` in a transaction with the RLS context set (transaction-local, so it
   * can never leak to another request on the same pooled connection).
   * Every query on a tenant table must go through this.
   */
  async withContext<T>(
    ctx: DbContext,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await PrismaService.applyContext(tx, ctx);
      return fn(tx);
    });
  }

  /** Replaces the whole context mid-transaction (used when accepting an invitation). */
  static async applyContext(tx: Prisma.TransactionClient, ctx: DbContext): Promise<void> {
    await tx.$queryRaw`SELECT
      set_config('app.user_id', ${ctx.userId ?? ''}, true),
      set_config('app.org_id', ${ctx.orgId ?? ''}, true),
      set_config('app.is_platform_admin', ${ctx.isPlatformAdmin ? 'true' : ''}, true),
      set_config('app.invite_token_hash', ${ctx.inviteTokenHash ?? ''}, true)`;
  }
}