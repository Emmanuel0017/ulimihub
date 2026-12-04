import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  organisationId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Standalone write (auth events, which have no org). */
  async record(entry: AuditEntry): Promise<void> {
    await this.prisma.withContext({ orgId: entry.organisationId ?? undefined }, (tx) =>
      this.recordTx(tx, entry),
    );
  }

  /**
   * Write inside an existing transaction so the audit row commits or rolls back
   * with the change it describes.
   * createMany (no RETURNING) on purpose: org-less rows would fail the SELECT policy.
   */
  async recordTx(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
    await tx.auditLog.createMany({
      data: [
        {
          organisationId: entry.organisationId ?? null,
          actorUserId: entry.actorUserId ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          metadata: entry.metadata,
          ipAddress: entry.ipAddress ?? null,
        },
      ],
    });
  }
}