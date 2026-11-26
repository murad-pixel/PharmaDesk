import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type DbClient = Prisma.TransactionClient;

export async function withTransaction<T>(
  fn: (tx: DbClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number },
): Promise<T> {
  return prisma.$transaction(fn, {
    maxWait: options?.maxWait ?? 5000,
    timeout: options?.timeout ?? 15000,
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  });
}
