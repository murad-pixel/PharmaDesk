import { Prisma, StockMovementType } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { withTransaction, type DbClient } from "@/server/db/tx";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import type {
  AdjustStockInput,
  ListBatchesQuery,
  WriteOffExpiredInput,
} from "./inventory.schema";

export interface StockMovementParams {
  pharmacyId: string;
  batchId: string;
  type: StockMovementType;
  quantityChange: number;
  reason?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  userId?: string | null;
}

export async function applyStockMovement(
  tx: DbClient,
  params: StockMovementParams,
) {
  if (params.quantityChange === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Quantity change cannot be zero");
  }

  // Row lock on the batch for update
  const [lockedBatch] = await tx.$queryRaw<
    Array<{
      id: string;
      pharmacy_id: string;
      medicine_id: string;
      batch_no: string;
      quantity: number;
      sale_price: Prisma.Decimal;
      purchase_price: Prisma.Decimal;
      expiry_date: Date;
    }>
  >`SELECT id, pharmacy_id, medicine_id, batch_no, quantity, sale_price, purchase_price, expiry_date 
    FROM batches 
    WHERE id = ${params.batchId}::uuid AND pharmacy_id = ${params.pharmacyId}::uuid 
    FOR UPDATE`;

  if (!lockedBatch) {
    throw new AppError(404, "NOT_FOUND", "Batch not found");
  }

  const newQuantity = lockedBatch.quantity + params.quantityChange;
  if (newQuantity < 0) {
    throw new AppError(
      409,
      "INSUFFICIENT_STOCK",
      `Insufficient stock in batch ${lockedBatch.batch_no}. Available: ${lockedBatch.quantity}, requested deduction: ${Math.abs(params.quantityChange)}`,
    );
  }

  const updatedBatch = await tx.batch.update({
    where: { id: params.batchId },
    data: { quantity: newQuantity },
  });

  const movement = await tx.stockMovement.create({
    data: {
      pharmacyId: params.pharmacyId,
      batchId: params.batchId,
      type: params.type,
      quantityChange: params.quantityChange,
      reason: params.reason ?? null,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
      userId: params.userId ?? null,
    },
  });

  return { batch: updatedBatch, movement };
}

export async function adjustBatch(
  actor: AuthenticatedUser,
  input: AdjustStockInput,
) {
  return withTransaction(async (tx) => {
    const { batch, movement } = await applyStockMovement(tx, {
      pharmacyId: actor.pharmacyId,
      batchId: input.batchId,
      type: StockMovementType.ADJUSTMENT,
      quantityChange: input.quantityChange,
      reason: input.reason,
      userId: actor.id,
    });

    await recordAuditLog(tx, {
      pharmacyId: actor.pharmacyId,
      userId: actor.id,
      action: "STOCK_ADJUSTED",
      entityType: "batch",
      entityId: batch.id,
      metadata: {
        batchNo: batch.batchNo,
        quantityChange: input.quantityChange,
        newQuantity: batch.quantity,
        reason: input.reason,
      },
    });

    return { batch, movement };
  });
}

export async function writeOffExpired(
  actor: AuthenticatedUser,
  input: WriteOffExpiredInput,
) {
  return withTransaction(async (tx) => {
    const results = [];
    for (const batchId of input.batchIds) {
      const batch = await tx.batch.findFirst({
        where: { id: batchId, pharmacyId: actor.pharmacyId },
      });

      if (!batch) {
        throw new AppError(404, "NOT_FOUND", `Batch ${batchId} not found`);
      }

      if (batch.quantity > 0) {
        const { batch: updated, movement } = await applyStockMovement(tx, {
          pharmacyId: actor.pharmacyId,
          batchId: batch.id,
          type: StockMovementType.EXPIRED_WRITEOFF,
          quantityChange: -batch.quantity,
          reason: input.reason,
          userId: actor.id,
        });

        await recordAuditLog(tx, {
          pharmacyId: actor.pharmacyId,
          userId: actor.id,
          action: "EXPIRED_WRITEOFF",
          entityType: "batch",
          entityId: batch.id,
          metadata: {
            batchNo: batch.batchNo,
            writtenOffQuantity: batch.quantity,
            reason: input.reason,
          },
        });

        results.push({ batch: updated, movement });
      }
    }

    return { writtenOffCount: results.length, batches: results.map((r) => r.batch) };
  });
}

export async function listBatches(
  actor: AuthenticatedUser,
  query: ListBatchesQuery,
) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  let expiryFilter: Prisma.DateTimeFilter | undefined;
  if (query.expiry === "expired") {
    expiryFilter = { lt: today };
  } else if (query.expiry === "30") {
    const future30 = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
    expiryFilter = { gte: today, lte: future30 };
  } else if (query.expiry === "60") {
    const future60 = new Date(today.getTime() + 60 * 24 * 60 * 60 * 1000);
    expiryFilter = { gte: today, lte: future60 };
  } else if (query.expiry === "90") {
    const future90 = new Date(today.getTime() + 90 * 24 * 60 * 60 * 1000);
    expiryFilter = { gte: today, lte: future90 };
  }

  const where: Prisma.BatchWhereInput = {
    pharmacyId: actor.pharmacyId,
    ...(query.medicineId ? { medicineId: query.medicineId } : {}),
    ...(expiryFilter ? { expiryDate: expiryFilter } : {}),
    ...(query.inStock ? { quantity: { gt: 0 } } : {}),
    ...(query.q
      ? {
          OR: [
            { batchNo: { contains: query.q, mode: "insensitive" } },
            {
              medicine: {
                OR: [
                  { brandName: { contains: query.q, mode: "insensitive" } },
                  { genericName: { contains: query.q, mode: "insensitive" } },
                  { barcode: { contains: query.q, mode: "insensitive" } },
                ],
              },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.batch.findMany({
      where,
      include: {
        medicine: {
          select: {
            id: true,
            brandName: true,
            genericName: true,
            strength: true,
            dosageForm: true,
            barcode: true,
            reorderLevel: true,
          },
        },
      },
      orderBy: [{ expiryDate: "asc" }, { batchNo: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.batch.count({ where }),
  ]);

  return {
    items: items.map((b) => ({
      ...b,
      purchasePrice: b.purchasePrice.toString(),
      salePrice: b.salePrice.toString(),
      expiryDate: b.expiryDate.toISOString().slice(0, 10),
    })),
    total,
  };
}

export async function getBatchMovements(
  actor: AuthenticatedUser,
  batchId: string,
) {
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, pharmacyId: actor.pharmacyId },
    include: {
      medicine: {
        select: {
          brandName: true,
          genericName: true,
          strength: true,
          dosageForm: true,
        },
      },
    },
  });

  if (!batch) {
    throw new AppError(404, "NOT_FOUND", "Batch not found");
  }

  const movements = await prisma.stockMovement.findMany({
    where: { batchId, pharmacyId: actor.pharmacyId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return {
    batch: {
      ...batch,
      purchasePrice: batch.purchasePrice.toString(),
      salePrice: batch.salePrice.toString(),
      expiryDate: batch.expiryDate.toISOString().slice(0, 10),
    },
    movements,
  };
}

export async function getAlertSummary(actor: AuthenticatedUser) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const future30 = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  const future60 = new Date(today.getTime() + 60 * 24 * 60 * 60 * 1000);
  const future90 = new Date(today.getTime() + 90 * 24 * 60 * 60 * 1000);

  const [expiredCount, expiring30Count, expiring60Count, expiring90Count] =
    await Promise.all([
      prisma.batch.count({
        where: {
          pharmacyId: actor.pharmacyId,
          expiryDate: { lt: today },
          quantity: { gt: 0 },
        },
      }),
      prisma.batch.count({
        where: {
          pharmacyId: actor.pharmacyId,
          expiryDate: { gte: today, lte: future30 },
          quantity: { gt: 0 },
        },
      }),
      prisma.batch.count({
        where: {
          pharmacyId: actor.pharmacyId,
          expiryDate: { gte: today, lte: future60 },
          quantity: { gt: 0 },
        },
      }),
      prisma.batch.count({
        where: {
          pharmacyId: actor.pharmacyId,
          expiryDate: { gte: today, lte: future90 },
          quantity: { gt: 0 },
        },
      }),
    ]);

  // Aggregate medicine sellable stock for low-stock and out-of-stock
  const rawStock = await prisma.$queryRaw<
    Array<{
      medicine_id: string;
      reorder_level: number;
      sellable_stock: bigint | number;
    }>
  >`
    SELECT 
      m.id as medicine_id,
      m.reorder_level,
      COALESCE(SUM(CASE WHEN b.expiry_date >= ${today} THEN b.quantity ELSE 0 END), 0) as sellable_stock
    FROM medicines m
    LEFT JOIN batches b ON b.medicine_id = m.id AND b.pharmacy_id = m.pharmacy_id
    WHERE m.pharmacy_id = ${actor.pharmacyId}::uuid AND m.is_active = true
    GROUP BY m.id, m.reorder_level
  `;

  let lowStock = 0;
  let outOfStock = 0;

  for (const row of rawStock) {
    const stock = Number(row.sellable_stock);
    if (stock === 0) {
      outOfStock++;
    } else if (stock <= row.reorder_level) {
      lowStock++;
    }
  }

  return {
    expired: expiredCount,
    expiring30: expiring30Count,
    expiring60: expiring60Count,
    expiring90: expiring90Count,
    lowStock,
    outOfStock,
  };
}

export async function getLowStockList(actor: AuthenticatedUser) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      brand_name: string;
      generic_name: string;
      strength: string | null;
      dosage_form: string;
      reorder_level: number;
      sellable_stock: bigint | number;
    }>
  >`
    SELECT 
      m.id,
      m.brand_name,
      m.generic_name,
      m.strength,
      m.dosage_form,
      m.reorder_level,
      COALESCE(SUM(CASE WHEN b.expiry_date >= ${today} THEN b.quantity ELSE 0 END), 0) as sellable_stock
    FROM medicines m
    LEFT JOIN batches b ON b.medicine_id = m.id AND b.pharmacy_id = m.pharmacy_id
    WHERE m.pharmacy_id = ${actor.pharmacyId}::uuid AND m.is_active = true
    GROUP BY m.id, m.brand_name, m.generic_name, m.strength, m.dosage_form, m.reorder_level
    HAVING COALESCE(SUM(CASE WHEN b.expiry_date >= ${today} THEN b.quantity ELSE 0 END), 0) <= m.reorder_level
    ORDER BY sellable_stock ASC, m.brand_name ASC
  `;

  return rows.map((r) => ({
    id: r.id,
    brandName: r.brand_name,
    genericName: r.generic_name,
    strength: r.strength,
    dosageForm: r.dosage_form,
    reorderLevel: r.reorder_level,
    sellableStock: Number(r.sellable_stock),
  }));
}

export async function getConsistencyCheck(actor: AuthenticatedUser) {
  const discrepancies = await prisma.$queryRaw<
    Array<{
      batch_id: string;
      batch_no: string;
      medicine_name: string;
      recorded_quantity: number;
      ledger_sum: bigint | number;
    }>
  >`
    SELECT 
      b.id as batch_id,
      b.batch_no,
      m.brand_name as medicine_name,
      b.quantity as recorded_quantity,
      COALESCE(SUM(sm.quantity_change), 0) as ledger_sum
    FROM batches b
    JOIN medicines m ON m.id = b.medicine_id
    LEFT JOIN stock_movements sm ON sm.batch_id = b.id
    WHERE b.pharmacy_id = ${actor.pharmacyId}::uuid
    GROUP BY b.id, b.batch_no, m.brand_name, b.quantity
    HAVING b.quantity <> COALESCE(SUM(sm.quantity_change), 0)
  `;

  const totalBatches = await prisma.batch.count({
    where: { pharmacyId: actor.pharmacyId },
  });

  return {
    ok: discrepancies.length === 0,
    checkedBatches: totalBatches,
    discrepancies: discrepancies.map((d) => ({
      batchId: d.batch_id,
      batchNo: d.batch_no,
      medicineName: d.medicine_name,
      recordedQuantity: d.recorded_quantity,
      ledgerSum: Number(d.ledger_sum),
      difference: d.recorded_quantity - Number(d.ledger_sum),
    })),
  };
}
