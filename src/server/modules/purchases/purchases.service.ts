import Decimal from "decimal.js";
import { StockMovementType } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { withTransaction } from "@/server/db/tx";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import { applyStockMovement } from "@/server/modules/inventory/inventory.service";
import type {
  CreatePurchaseInput,
  ListPurchasesQuery,
  UpdatePurchasePaymentInput,
} from "./purchases.schema";

export async function createPurchase(
  actor: AuthenticatedUser,
  input: CreatePurchaseInput,
  options?: { allowExpired?: boolean },
) {
  const supplier = await prisma.supplier.findFirst({
    where: { id: input.supplierId, pharmacyId: actor.pharmacyId },
  });

  if (!supplier) {
    throw new AppError(404, "NOT_FOUND", "Supplier not found");
  }

  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  // Validate expiry dates
  for (const item of input.items) {
    const expDate = new Date(`${item.expiryDate}T00:00:00.000Z`);
    if (!options?.allowExpired && expDate < today) {
      throw new AppError(
        400,
        "EXPIRY_IN_PAST",
        `Batch ${item.batchNo} has expiry date ${item.expiryDate} in the past. Expired batches cannot be purchased unless explicitly authorized.`,
      );
    }
  }

  // Calculate total amount
  let totalAmount = new Decimal(0);
  for (const item of input.items) {
    const lineTotal = new Decimal(item.unitCost).mul(item.quantity);
    totalAmount = totalAmount.add(lineTotal);
  }

  const paidAmount = new Decimal(input.paidAmount);

  return withTransaction(async (tx) => {
    const purchase = await tx.purchase.create({
      data: {
        pharmacyId: actor.pharmacyId,
        supplierId: input.supplierId,
        supplierInvoiceNo: input.supplierInvoiceNo ?? null,
        purchaseDate: new Date(`${input.purchaseDate}T00:00:00.000Z`),
        totalAmount: totalAmount.toFixed(2),
        paidAmount: paidAmount.toFixed(2),
        createdBy: actor.id,
      },
    });

    const createdItems = [];

    for (const item of input.items) {
      const medicine = await tx.medicine.findFirst({
        where: { id: item.medicineId, pharmacyId: actor.pharmacyId },
      });

      if (!medicine) {
        throw new AppError(404, "NOT_FOUND", `Medicine ${item.medicineId} not found`);
      }

      const expDate = new Date(`${item.expiryDate}T00:00:00.000Z`);

      // Find or create batch
      let batch = await tx.batch.findUnique({
        where: {
          medicineId_batchNo_expiryDate: {
            medicineId: item.medicineId,
            batchNo: item.batchNo,
            expiryDate: expDate,
          },
        },
      });

      if (!batch) {
        batch = await tx.batch.create({
          data: {
            pharmacyId: actor.pharmacyId,
            medicineId: item.medicineId,
            batchNo: item.batchNo,
            expiryDate: expDate,
            purchasePrice: new Decimal(item.unitCost).toFixed(2),
            salePrice: new Decimal(item.salePrice).toFixed(2),
            quantity: 0,
          },
        });
      } else {
        // Update price info if updated
        batch = await tx.batch.update({
          where: { id: batch.id },
          data: {
            purchasePrice: new Decimal(item.unitCost).toFixed(2),
            salePrice: new Decimal(item.salePrice).toFixed(2),
          },
        });
      }

      // Apply stock movement
      await applyStockMovement(tx, {
        pharmacyId: actor.pharmacyId,
        batchId: batch.id,
        type: StockMovementType.PURCHASE,
        quantityChange: item.quantity,
        referenceType: "purchase",
        referenceId: purchase.id,
        userId: actor.id,
      });

      const purchaseItem = await tx.purchaseItem.create({
        data: {
          purchaseId: purchase.id,
          batchId: batch.id,
          quantity: item.quantity,
          unitCost: new Decimal(item.unitCost).toFixed(2),
        },
        include: {
          batch: true,
        },
      });

      createdItems.push(purchaseItem);
    }

    await recordAuditLog(tx, {
      pharmacyId: actor.pharmacyId,
      userId: actor.id,
      action: "PURCHASE_CREATED",
      entityType: "purchase",
      entityId: purchase.id,
      metadata: {
        totalAmount: totalAmount.toFixed(2),
        supplierId: input.supplierId,
        itemCount: input.items.length,
      },
    });

    return {
      ...purchase,
      totalAmount: new Decimal(purchase.totalAmount).toFixed(2),
      paidAmount: new Decimal(purchase.paidAmount).toFixed(2),
      purchaseDate: purchase.purchaseDate.toISOString().slice(0, 10),
      items: createdItems.map((ci) => ({
        ...ci,
        unitCost: new Decimal(ci.unitCost).toFixed(2),
        batch: {
          ...ci.batch,
          purchasePrice: new Decimal(ci.batch.purchasePrice).toFixed(2),
          salePrice: new Decimal(ci.batch.salePrice).toFixed(2),
          expiryDate: ci.batch.expiryDate.toISOString().slice(0, 10),
        },
      })),
    };
  });
}

export async function listPurchases(
  actor: AuthenticatedUser,
  query: ListPurchasesQuery,
) {
  const where = {
    pharmacyId: actor.pharmacyId,
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
    ...(query.from || query.to
      ? {
          purchaseDate: {
            ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
            ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.purchase.findMany({
      where,
      include: {
        supplier: {
          select: { id: true, name: true, phone: true },
        },
        createdByUser: {
          select: { id: true, name: true },
        },
        _count: {
          select: { items: true },
        },
      },
      orderBy: { purchaseDate: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.purchase.count({ where }),
  ]);

  return {
    items: items.map((p) => ({
      ...p,
      totalAmount: new Decimal(p.totalAmount).toFixed(2),
      paidAmount: new Decimal(p.paidAmount).toFixed(2),
      purchaseDate: p.purchaseDate.toISOString().slice(0, 10),
    })),
    total,
  };
}

export async function getPurchaseById(
  actor: AuthenticatedUser,
  id: string,
) {
  const purchase = await prisma.purchase.findFirst({
    where: { id, pharmacyId: actor.pharmacyId },
    include: {
      supplier: true,
      createdByUser: {
        select: { id: true, name: true, email: true },
      },
      items: {
        include: {
          batch: {
            include: {
              medicine: {
                select: {
                  id: true,
                  brandName: true,
                  genericName: true,
                  strength: true,
                  dosageForm: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!purchase) {
    throw new AppError(404, "NOT_FOUND", "Purchase not found");
  }

  return {
    ...purchase,
    totalAmount: new Decimal(purchase.totalAmount).toFixed(2),
    paidAmount: new Decimal(purchase.paidAmount).toFixed(2),
    purchaseDate: purchase.purchaseDate.toISOString().slice(0, 10),
    items: purchase.items.map((it) => ({
      ...it,
      unitCost: new Decimal(it.unitCost).toFixed(2),
      batch: {
        ...it.batch,
        purchasePrice: new Decimal(it.batch.purchasePrice).toFixed(2),
        salePrice: new Decimal(it.batch.salePrice).toFixed(2),
        expiryDate: it.batch.expiryDate.toISOString().slice(0, 10),
      },
    })),
  };
}

export async function updatePurchasePayment(
  actor: AuthenticatedUser,
  id: string,
  input: UpdatePurchasePaymentInput,
) {
  const purchase = await prisma.purchase.findFirst({
    where: { id, pharmacyId: actor.pharmacyId },
  });

  if (!purchase) {
    throw new AppError(404, "NOT_FOUND", "Purchase not found");
  }

  const paidAmount = new Decimal(input.paidAmount);
  if (paidAmount.gt(purchase.totalAmount)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `Paid amount cannot exceed total purchase amount of ${purchase.totalAmount}`,
    );
  }

  const updated = await prisma.purchase.update({
    where: { id },
    data: {
      paidAmount: paidAmount.toFixed(2),
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "PURCHASE_PAYMENT_UPDATED",
    entityType: "purchase",
    entityId: purchase.id,
    metadata: {
      previousPaidAmount: new Decimal(purchase.paidAmount).toFixed(2),
      newPaidAmount: new Decimal(updated.paidAmount).toFixed(2),
    },
  });

  return {
    ...updated,
    totalAmount: new Decimal(updated.totalAmount).toFixed(2),
    paidAmount: new Decimal(updated.paidAmount).toFixed(2),
    purchaseDate: updated.purchaseDate.toISOString().slice(0, 10),
  };
}
