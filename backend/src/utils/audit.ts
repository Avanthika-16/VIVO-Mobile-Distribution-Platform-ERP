import { Prisma, PrismaClient } from '@prisma/client';

type TxClient = Prisma.TransactionClient | PrismaClient;

export async function logAudit(
  db: TxClient,
  params: {
    userId?: string | null;
    action: string;
    entityName: string;
    entityId: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  }
) {
  return db.auditLog.create({
    data: {
      user_id: params.userId ?? null,
      action: params.action,
      entity_name: params.entityName,
      entity_id: params.entityId,
      reason: params.reason ?? null,
      metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : undefined,
    },
  });
}
