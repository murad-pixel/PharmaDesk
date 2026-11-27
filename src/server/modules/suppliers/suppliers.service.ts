import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  UpdateSupplierInput,
} from "./suppliers.schema";

export async function listSuppliers(
  actor: AuthenticatedUser,
  query: ListSuppliersQuery,
) {
  const where = {
    pharmacyId: actor.pharmacyId,
    ...(query.active === "true"
      ? { isActive: true }
      : query.active === "false"
        ? { isActive: false }
        : {}),
    ...(query.q
      ? {
          name: {
            contains: query.q,
            mode: "insensitive" as const,
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.supplier.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.supplier.count({ where }),
  ]);

  return { items, total };
}

export async function getSupplierById(
  actor: AuthenticatedUser,
  id: string,
) {
  const supplier = await prisma.supplier.findFirst({
    where: { id, pharmacyId: actor.pharmacyId },
  });

  if (!supplier) {
    throw new AppError(404, "NOT_FOUND", "Supplier not found");
  }

  return supplier;
}

export async function createSupplier(
  actor: AuthenticatedUser,
  input: CreateSupplierInput,
) {
  const supplier = await prisma.supplier.create({
    data: {
      pharmacyId: actor.pharmacyId,
      name: input.name,
      phone: input.phone ?? null,
      address: input.address ?? null,
      isActive: true,
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "SUPPLIER_CREATED",
    entityType: "supplier",
    entityId: supplier.id,
    metadata: { name: supplier.name },
  });

  return supplier;
}

export async function updateSupplier(
  actor: AuthenticatedUser,
  id: string,
  input: UpdateSupplierInput,
) {
  const existing = await prisma.supplier.findFirst({
    where: { id, pharmacyId: actor.pharmacyId },
  });

  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Supplier not found");
  }

  const updated = await prisma.supplier.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "SUPPLIER_UPDATED",
    entityType: "supplier",
    entityId: updated.id,
    metadata: { changes: input },
  });

  return updated;
}
