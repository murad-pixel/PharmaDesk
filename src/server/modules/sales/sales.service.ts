import Decimal from "decimal.js";
import { Prisma, SaleStatus, StockMovementType } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { withTransaction } from "@/server/db/tx";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import { applyStockMovement } from "@/server/modules/inventory/inventory.service";
import type { CreateSaleInput, ListSalesQuery, VoidSaleInput } from "./sales.schema";

export async function createSale(actor: AuthenticatedUser, input: CreateSaleInput) {
  // Idempotency check: if clientRequestId was already processed, return the original sale
  if (input.clientRequestId) {
    const existing = await prisma.sale.findUnique({
      where: {
        pharmacyId_clientRequestId: {
          pharmacyId: actor.pharmacyId,
          clientRequestId: input.clientRequestId,
        },
      },
      include: {
        items: {
          include: {
            batch: true,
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
    });

    if (existing) {
      return formatSaleResponse(existing);
    }
  }

  // Fetch pharmacy settings (VAT and discount limits)
  const pharmacy = await prisma.pharmacy.findUnique({
    where: { id: actor.pharmacyId },
    select: {
      vatPercent: true,
      cashierMaxDiscountPercent: true,
    },
  });

  if (!pharmacy) {
    throw new AppError(404, "NOT_FOUND", "Pharmacy not found");
  }

  return withTransaction(async (tx) => {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    // Verify stock and allocate batches using FEFO
    const allocatedLines: Array<{
      medicineId: string;
      batchId: string;
      batchNo: string;
      quantity: number;
      unitPrice: Decimal;
      unitCost: Decimal;
      lineTotal: Decimal;
    }> = [];

    let calculatedSubtotal = new Decimal(0);

    for (let idx = 0; idx < input.items.length; idx++) {
      const item = input.items[idx];

      const medicine = await tx.medicine.findFirst({
        where: { id: item.medicineId, pharmacyId: actor.pharmacyId, isActive: true },
      });

      if (!medicine) {
        throw new AppError(404, "NOT_FOUND", `Medicine ${item.medicineId} not found or inactive`);
      }

      // Query non-expired batches ordered by expiryDate ASC with row locks FOR UPDATE
      const availableBatches = await tx.$queryRaw<
        Array<{
          id: string;
          batch_no: string;
          expiry_date: Date;
          purchase_price: Prisma.Decimal;
          sale_price: Prisma.Decimal;
          quantity: number;
        }>
      >`
        SELECT id, batch_no, expiry_date, purchase_price, sale_price, quantity
        FROM batches
        WHERE pharmacy_id = ${actor.pharmacyId}::uuid
          AND medicine_id = ${item.medicineId}::uuid
          AND expiry_date >= ${today}
          AND quantity > 0
        ORDER BY expiry_date ASC, id ASC
        FOR UPDATE
      `;

      const totalAvailable = availableBatches.reduce((acc, b) => acc + b.quantity, 0);

      if (totalAvailable < item.quantity) {
        throw new AppError(
          409,
          "INSUFFICIENT_STOCK",
          `Only ${totalAvailable} left in stock for ${medicine.brandName}`,
          [
            {
              field: `items[${idx}].quantity`,
              issue: `max ${totalAvailable}`,
            },
          ],
        );
      }

      // Deduct from batches using FEFO
      let remainingNeeded = item.quantity;
      for (const batch of availableBatches) {
        if (remainingNeeded <= 0) break;

        const deduct = Math.min(batch.quantity, remainingNeeded);
        const unitPrice = new Decimal(batch.sale_price.toString());
        const unitCost = new Decimal(batch.purchase_price.toString());
        const lineTotal = unitPrice.mul(deduct);

        allocatedLines.push({
          medicineId: item.medicineId,
          batchId: batch.id,
          batchNo: batch.batch_no,
          quantity: deduct,
          unitPrice,
          unitCost,
          lineTotal,
        });

        calculatedSubtotal = calculatedSubtotal.add(lineTotal);
        remainingNeeded -= deduct;
      }
    }

    // Calculate discount
    let discountAmount = new Decimal(0);
    if (input.discount) {
      if (input.discount.type === "PERCENT") {
        const pct = new Decimal(input.discount.value);
        if (pct.gt(100)) {
          throw new AppError(400, "VALIDATION_ERROR", "Discount percent cannot exceed 100%");
        }
        discountAmount = calculatedSubtotal.mul(pct).div(100).toDecimalPlaces(2);
      } else {
        discountAmount = new Decimal(input.discount.value);
        if (discountAmount.gt(calculatedSubtotal)) {
          throw new AppError(400, "VALIDATION_ERROR", "Discount cannot exceed subtotal");
        }
      }

      // Check cashier discount limit
      if (actor.role === "CASHIER") {
        const maxPercent = new Decimal(pharmacy.cashierMaxDiscountPercent);
        const actualPercent = calculatedSubtotal.gt(0)
          ? discountAmount.mul(100).div(calculatedSubtotal)
          : new Decimal(0);

        if (actualPercent.gt(maxPercent)) {
          throw new AppError(
            403,
            "DISCOUNT_LIMIT_EXCEEDED",
            `Cashiers cannot give more than ${maxPercent}% discount. Requested: ${actualPercent.toFixed(1)}%`,
          );
        }
      }
    }

    // Calculate VAT and Total
    const taxableAmount = calculatedSubtotal.sub(discountAmount);
    const vatPercent = new Decimal(pharmacy.vatPercent);
    const vatAmount = taxableAmount.mul(vatPercent).div(100).toDecimalPlaces(2);
    const totalAmount = taxableAmount.add(vatAmount);

    let amountReceivedDec: Decimal | null = null;
    let changeDec: Decimal | null = null;
    if (input.amountReceived) {
      amountReceivedDec = new Decimal(input.amountReceived);
      if (amountReceivedDec.lt(totalAmount)) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `Amount received (${amountReceivedDec.toFixed(2)}) is less than total amount (${totalAmount.toFixed(2)})`,
        );
      }
      changeDec = amountReceivedDec.sub(totalAmount);
    }

    // Generate atomic sequential invoice number for the current year
    const currentYear = now.getUTCFullYear();
    const [counter] = await tx.$queryRaw<Array<{ last_number: number }>>`
      INSERT INTO invoice_counters (pharmacy_id, year, last_number, created_at, updated_at)
      VALUES (${actor.pharmacyId}::uuid, ${currentYear}, 1, now(), now())
      ON CONFLICT (pharmacy_id, year)
      DO UPDATE SET last_number = invoice_counters.last_number + 1, updated_at = now()
      RETURNING last_number
    `;

    const invoiceNo = `INV-${currentYear}-${String(counter.last_number).padStart(6, "0")}`;

    // Create Sale record
    const sale = await tx.sale.create({
      data: {
        pharmacyId: actor.pharmacyId,
        invoiceNo,
        soldBy: actor.id,
        subtotal: calculatedSubtotal.toFixed(2),
        discountAmount: discountAmount.toFixed(2),
        vatAmount: vatAmount.toFixed(2),
        total: totalAmount.toFixed(2),
        paymentMethod: input.paymentMethod,
        amountReceived: amountReceivedDec ? amountReceivedDec.toFixed(2) : null,
        status: SaleStatus.COMPLETED,
        clientRequestId: input.clientRequestId ?? null,
      },
    });

    // Create sale items and apply stock deduction movements
    const createdItems = [];
    for (const line of allocatedLines) {
      await applyStockMovement(tx, {
        pharmacyId: actor.pharmacyId,
        batchId: line.batchId,
        type: StockMovementType.SALE,
        quantityChange: -line.quantity,
        referenceType: "sale",
        referenceId: sale.id,
        userId: actor.id,
      });

      const saleItem = await tx.saleItem.create({
        data: {
          saleId: sale.id,
          batchId: line.batchId,
          medicineId: line.medicineId,
          quantity: line.quantity,
          unitPrice: line.unitPrice.toFixed(2),
          unitCost: line.unitCost.toFixed(2),
          lineTotal: line.lineTotal.toFixed(2),
        },
      });

      createdItems.push({
        ...saleItem,
        batchNo: line.batchNo,
      });
    }

    await recordAuditLog(tx, {
      pharmacyId: actor.pharmacyId,
      userId: actor.id,
      action: "SALE_COMPLETED",
      entityType: "sale",
      entityId: sale.id,
      metadata: {
        invoiceNo,
        total: totalAmount.toFixed(2),
        paymentMethod: input.paymentMethod,
        itemsCount: createdItems.length,
      },
    });

    return {
      id: sale.id,
      invoiceNo: sale.invoiceNo,
      subtotal: calculatedSubtotal.toFixed(2),
      discountAmount: discountAmount.toFixed(2),
      vatAmount: vatAmount.toFixed(2),
      total: totalAmount.toFixed(2),
      amountReceived: amountReceivedDec ? amountReceivedDec.toFixed(2) : null,
      change: changeDec ? changeDec.toFixed(2) : "0.00",
      paymentMethod: sale.paymentMethod,
      status: sale.status,
      soldAt: sale.soldAt.toISOString(),
      items: createdItems.map((ci) => ({
        medicineId: ci.medicineId,
        batchId: ci.batchId,
        batchNo: ci.batchNo,
        quantity: ci.quantity,
        unitPrice: ci.unitPrice.toString(),
        lineTotal: ci.lineTotal.toString(),
      })),
    };
  });
}

export async function voidSale(
  actor: AuthenticatedUser,
  saleId: string,
  input: VoidSaleInput,
) {
  const sale = await prisma.sale.findFirst({
    where: { id: saleId, pharmacyId: actor.pharmacyId },
    include: {
      items: true,
    },
  });

  if (!sale) {
    throw new AppError(404, "NOT_FOUND", "Sale not found");
  }

  if (sale.status === SaleStatus.VOIDED) {
    throw new AppError(409, "ALREADY_VOIDED", "Sale has already been voided");
  }

  return withTransaction(async (tx) => {
    // Restore stock to exact batches
    for (const item of sale.items) {
      await applyStockMovement(tx, {
        pharmacyId: actor.pharmacyId,
        batchId: item.batchId,
        type: StockMovementType.SALE_VOID,
        quantityChange: item.quantity,
        reason: input.reason,
        referenceType: "sale_void",
        referenceId: sale.id,
        userId: actor.id,
      });
    }

    const voided = await tx.sale.update({
      where: { id: sale.id },
      data: {
        status: SaleStatus.VOIDED,
        voidedBy: actor.id,
        voidedAt: new Date(),
        voidReason: input.reason,
      },
    });

    await recordAuditLog(tx, {
      pharmacyId: actor.pharmacyId,
      userId: actor.id,
      action: "SALE_VOIDED",
      entityType: "sale",
      entityId: sale.id,
      metadata: {
        invoiceNo: sale.invoiceNo,
        reason: input.reason,
      },
    });

    return formatSaleResponse(voided);
  });
}

export async function listSales(actor: AuthenticatedUser, query: ListSalesQuery) {
  const where: Prisma.SaleWhereInput = {
    pharmacyId: actor.pharmacyId,
    // Cashier can only see their own sales
    ...(actor.role === "CASHIER" ? { soldBy: actor.id } : query.soldBy ? { soldBy: query.soldBy } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.from || query.to
      ? {
          soldAt: {
            ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
            ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
    ...(query.q
      ? {
          invoiceNo: {
            contains: query.q,
            mode: "insensitive",
          },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.sale.findMany({
      where,
      include: {
        soldByUser: { select: { id: true, name: true } },
        voidedByUser: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
      orderBy: { soldAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.sale.count({ where }),
  ]);

  return {
    items: items.map((s) => ({
      ...s,
      subtotal: new Decimal(s.subtotal).toFixed(2),
      discountAmount: new Decimal(s.discountAmount).toFixed(2),
      vatAmount: new Decimal(s.vatAmount).toFixed(2),
      total: new Decimal(s.total).toFixed(2),
      amountReceived: s.amountReceived ? new Decimal(s.amountReceived).toFixed(2) : null,
      soldAt: s.soldAt.toISOString(),
    })),
    total,
  };
}

export async function getSaleById(actor: AuthenticatedUser, id: string) {
  const where: Prisma.SaleWhereInput = {
    id,
    pharmacyId: actor.pharmacyId,
    ...(actor.role === "CASHIER" ? { soldBy: actor.id } : {}),
  };

  const sale = await prisma.sale.findFirst({
    where,
    include: {
      soldByUser: { select: { id: true, name: true, email: true } },
      voidedByUser: { select: { id: true, name: true, email: true } },
      pharmacy: {
        select: {
          name: true,
          address: true,
          phone: true,
          vatPercent: true,
        },
      },
      items: {
        include: {
          batch: {
            select: {
              batchNo: true,
              expiryDate: true,
            },
          },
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
  });

  if (!sale) {
    throw new AppError(404, "NOT_FOUND", "Sale not found");
  }

  return formatSaleResponse(sale);
}

function formatSaleResponse(sale: any) {
  const subtotal = new Decimal(sale.subtotal).toFixed(2);
  const discountAmount = new Decimal(sale.discountAmount).toFixed(2);
  const vatAmount = new Decimal(sale.vatAmount).toFixed(2);
  const total = new Decimal(sale.total).toFixed(2);
  const amountReceived = sale.amountReceived ? new Decimal(sale.amountReceived).toFixed(2) : null;
  const change = amountReceived ? new Decimal(amountReceived).sub(new Decimal(total)).toFixed(2) : "0.00";

  return {
    ...sale,
    subtotal,
    discountAmount,
    vatAmount,
    total,
    amountReceived,
    change,
    soldAt: sale.soldAt.toISOString(),
    items: sale.items?.map((it: any) => ({
      ...it,
      unitPrice: new Decimal(it.unitPrice).toFixed(2),
      unitCost: new Decimal(it.unitCost).toFixed(2),
      lineTotal: new Decimal(it.lineTotal).toFixed(2),
      batchNo: it.batch?.batchNo,
      expiryDate: it.batch?.expiryDate ? it.batch.expiryDate.toISOString().slice(0, 10) : null,
    })),
  };
}
