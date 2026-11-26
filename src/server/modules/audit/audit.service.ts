import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import type { DbClient } from "@/server/db/tx";

export interface AuditLogInput {
  pharmacyId: string;
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
}

export async function recordAuditLog(
  db: DbClient | typeof prisma,
  input: AuditLogInput,
): Promise<void> {
  await db.auditLog.create({
    data: {
      pharmacyId: input.pharmacyId,
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      metadata: input.metadata ?? Prisma.JsonNull,
    },
  });
}
