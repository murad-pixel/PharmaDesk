import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";

export async function listCategories(actor: AuthenticatedUser) {
  return prisma.category.findMany({
    where: { pharmacyId: actor.pharmacyId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, createdAt: true },
  });
}

export async function createCategory(
  actor: AuthenticatedUser,
  name: string,
) {
  const existing = await prisma.category.findFirst({
    where: {
      pharmacyId: actor.pharmacyId,
      name: { equals: name, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, "CONFLICT", "Category already exists");
  }

  const created = await prisma.category.create({
    data: { pharmacyId: actor.pharmacyId, name },
    select: { id: true, name: true, createdAt: true },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "CATEGORY_CREATED",
    entityType: "category",
    entityId: created.id,
    metadata: { name: created.name },
  });

  return created;
}

export async function updateCategory(
  actor: AuthenticatedUser,
  id: string,
  name: string,
) {
  const existing = await prisma.category.findFirst({
    where: { id, pharmacyId: actor.pharmacyId },
    select: { id: true, name: true },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Category not found");
  }

  const duplicate = await prisma.category.findFirst({
    where: {
      pharmacyId: actor.pharmacyId,
      name: { equals: name, mode: "insensitive" },
      id: { not: id },
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new AppError(409, "CONFLICT", "Category already exists");
  }

  const updated = await prisma.category.update({
    where: { id },
    data: { name },
    select: { id: true, name: true, createdAt: true },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "CATEGORY_UPDATED",
    entityType: "category",
    entityId: updated.id,
    metadata: { before: existing.name, after: updated.name },
  });

  return updated;
}
