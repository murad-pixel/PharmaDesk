import Decimal from "decimal.js";
import { Prisma, SaleStatus } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import type { ReportDateRangeQuery, TopMedicinesQuery } from "./reports.schema";

export async function getDashboardData(actor: AuthenticatedUser) {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));

  const isCashier = actor.role === "CASHIER";

  const salesWhere: Prisma.SaleWhereInput = {
    pharmacyId: actor.pharmacyId,
    status: SaleStatus.COMPLETED,
    soldAt: { gte: todayStart, lte: todayEnd },
    ...(isCashier ? { soldBy: actor.id } : {}),
  };

  const [todaySalesAggregate, todayInvoiceCount] = await Promise.all([
    prisma.sale.aggregate({
      where: salesWhere,
      _sum: { total: true },
    }),
    prisma.sale.count({
      where: salesWhere,
    }),
  ]);

  const todaySales = todaySalesAggregate._sum.total
    ? new Decimal(todaySalesAggregate._sum.total).toFixed(2)
    : "0.00";

  // Expired batches count
  const expiredCount = await prisma.batch.count({
    where: {
      pharmacyId: actor.pharmacyId,
      expiryDate: { lt: todayStart },
      quantity: { gt: 0 },
    },
  });

  // Low stock count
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
      COALESCE(SUM(CASE WHEN b.expiry_date >= ${todayStart} THEN b.quantity ELSE 0 END), 0) as sellable_stock
    FROM medicines m
    LEFT JOIN batches b ON b.medicine_id = m.id AND b.pharmacy_id = m.pharmacy_id
    WHERE m.pharmacy_id = ${actor.pharmacyId}::uuid AND m.is_active = true
    GROUP BY m.id, m.reorder_level
  `;

  let lowStockCount = 0;
  for (const row of rawStock) {
    const stock = Number(row.sellable_stock);
    if (stock <= row.reorder_level) {
      lowStockCount++;
    }
  }

  // 7-day revenue trend for Manager/Admin
  let sevenDayTrend: Array<{ date: string; sales: number; count: number }> = [];
  let recentSales: Array<{
    id: string;
    invoiceNo: string;
    total: string;
    soldBy: string;
    soldAt: string;
    paymentMethod: string;
  }> = [];

  if (!isCashier) {
    const sevenDaysAgo = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);

    const trendSales = await prisma.sale.findMany({
      where: {
        pharmacyId: actor.pharmacyId,
        status: SaleStatus.COMPLETED,
        soldAt: { gte: sevenDaysAgo, lte: todayEnd },
      },
      select: {
        soldAt: true,
        total: true,
      },
    });

    // Bucket by date (YYYY-MM-DD)
    const map = new Map<string, { sales: Decimal; count: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo.getTime() + i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      map.set(key, { sales: new Decimal(0), count: 0 });
    }

    for (const s of trendSales) {
      const key = s.soldAt.toISOString().slice(0, 10);
      const existing = map.get(key);
      if (existing) {
        existing.sales = existing.sales.add(new Decimal(s.total));
        existing.count++;
      }
    }

    sevenDayTrend = Array.from(map.entries()).map(([date, val]) => ({
      date,
      sales: Number(val.sales.toFixed(2)),
      count: val.count,
    }));

    // Recent 5 sales
    const recent = await prisma.sale.findMany({
      where: {
        pharmacyId: actor.pharmacyId,
        status: SaleStatus.COMPLETED,
      },
      include: {
        soldByUser: { select: { name: true } },
      },
      orderBy: { soldAt: "desc" },
      take: 5,
    });

    recentSales = recent.map((s) => ({
      id: s.id,
      invoiceNo: s.invoiceNo,
      total: new Decimal(s.total).toFixed(2),
      soldBy: s.soldByUser.name,
      soldAt: s.soldAt.toISOString(),
      paymentMethod: s.paymentMethod,
    }));
  }

  return {
    todaySales,
    todayInvoices: todayInvoiceCount,
    lowStock: lowStockCount,
    expiredBatches: expiredCount,
    sevenDayTrend,
    recentSales,
  };
}

export async function getSalesSummaryReport(
  actor: AuthenticatedUser,
  query: ReportDateRangeQuery,
) {
  const where: Prisma.SaleWhereInput = {
    pharmacyId: actor.pharmacyId,
    status: SaleStatus.COMPLETED,
    ...(query.from || query.to
      ? {
          soldAt: {
            ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
            ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const sales = await prisma.sale.findMany({
    where,
    orderBy: { soldAt: "asc" },
  });

  const dailyMap = new Map<
    string,
    {
      invoiceCount: number;
      subtotal: Decimal;
      discount: Decimal;
      vat: Decimal;
      total: Decimal;
    }
  >();

  let grandSubtotal = new Decimal(0);
  let grandDiscount = new Decimal(0);
  let grandVat = new Decimal(0);
  let grandTotal = new Decimal(0);

  for (const s of sales) {
    const day = s.soldAt.toISOString().slice(0, 10);
    const sub = new Decimal(s.subtotal);
    const disc = new Decimal(s.discountAmount);
    const vat = new Decimal(s.vatAmount);
    const tot = new Decimal(s.total);

    grandSubtotal = grandSubtotal.add(sub);
    grandDiscount = grandDiscount.add(disc);
    grandVat = grandVat.add(vat);
    grandTotal = grandTotal.add(tot);

    const existing = dailyMap.get(day);
    if (!existing) {
      dailyMap.set(day, {
        invoiceCount: 1,
        subtotal: sub,
        discount: disc,
        vat,
        total: tot,
      });
    } else {
      existing.invoiceCount++;
      existing.subtotal = existing.subtotal.add(sub);
      existing.discount = existing.discount.add(disc);
      existing.vat = existing.vat.add(vat);
      existing.total = existing.total.add(tot);
    }
  }

  const items = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    invoiceCount: val.invoiceCount,
    subtotal: val.subtotal.toFixed(2),
    discount: val.discount.toFixed(2),
    vat: val.vat.toFixed(2),
    total: val.total.toFixed(2),
  }));

  return {
    summary: {
      totalInvoices: sales.length,
      subtotal: grandSubtotal.toFixed(2),
      discount: grandDiscount.toFixed(2),
      vat: grandVat.toFixed(2),
      total: grandTotal.toFixed(2),
    },
    items,
  };
}

export async function getProfitReport(
  actor: AuthenticatedUser,
  query: ReportDateRangeQuery,
) {
  const whereSale: Prisma.SaleWhereInput = {
    pharmacyId: actor.pharmacyId,
    status: SaleStatus.COMPLETED,
    ...(query.from || query.to
      ? {
          soldAt: {
            ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
            ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const saleItems = await prisma.saleItem.findMany({
    where: {
      sale: whereSale,
    },
    include: {
      medicine: {
        select: {
          brandName: true,
          genericName: true,
          strength: true,
        },
      },
    },
  });

  const medMap = new Map<
    string,
    {
      medicineName: string;
      genericName: string;
      quantity: number;
      revenue: Decimal;
      cost: Decimal;
    }
  >();

  let totalRevenue = new Decimal(0);
  let totalCost = new Decimal(0);

  for (const item of saleItems) {
    const rev = new Decimal(item.lineTotal);
    const cost = new Decimal(item.unitCost).mul(item.quantity);

    totalRevenue = totalRevenue.add(rev);
    totalCost = totalCost.add(cost);

    const key = item.medicineId;
    const existing = medMap.get(key);
    if (!existing) {
      medMap.set(key, {
        medicineName: `${item.medicine.brandName} ${item.medicine.strength || ""}`.trim(),
        genericName: item.medicine.genericName,
        quantity: item.quantity,
        revenue: rev,
        cost,
      });
    } else {
      existing.quantity += item.quantity;
      existing.revenue = existing.revenue.add(rev);
      existing.cost = existing.cost.add(cost);
    }
  }

  const profit = totalRevenue.sub(totalCost);
  const marginPercent = totalRevenue.gt(0)
    ? profit.mul(100).div(totalRevenue).toFixed(1)
    : "0.0";

  const items = Array.from(medMap.values())
    .map((m) => {
      const p = m.revenue.sub(m.cost);
      const margin = m.revenue.gt(0) ? p.mul(100).div(m.revenue).toFixed(1) : "0.0";
      return {
        medicineName: m.medicineName,
        genericName: m.genericName,
        quantity: m.quantity,
        revenue: m.revenue.toFixed(2),
        cost: m.cost.toFixed(2),
        profit: p.toFixed(2),
        marginPercent: margin,
      };
    })
    .sort((a, b) => Number(b.profit) - Number(a.profit));

  return {
    summary: {
      totalRevenue: totalRevenue.toFixed(2),
      totalCost: totalCost.toFixed(2),
      totalProfit: profit.toFixed(2),
      marginPercent,
    },
    items,
  };
}

export async function getStockValuationReport(
  actor: AuthenticatedUser,
) {
  const batches = await prisma.batch.findMany({
    where: {
      pharmacyId: actor.pharmacyId,
      quantity: { gt: 0 },
    },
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
    orderBy: [{ medicine: { brandName: "asc" } }, { expiryDate: "asc" }],
  });

  let totalPieces = 0;
  let totalCostValuation = new Decimal(0);
  let totalSaleValuation = new Decimal(0);

  const items = batches.map((b) => {
    const costVal = new Decimal(b.purchasePrice).mul(b.quantity);
    const saleVal = new Decimal(b.salePrice).mul(b.quantity);

    totalPieces += b.quantity;
    totalCostValuation = totalCostValuation.add(costVal);
    totalSaleValuation = totalSaleValuation.add(saleVal);

    return {
      batchId: b.id,
      medicineName: b.medicine.brandName,
      genericName: b.medicine.genericName,
      strength: b.medicine.strength || "",
      dosageForm: b.medicine.dosageForm,
      batchNo: b.batchNo,
      expiryDate: b.expiryDate.toISOString().slice(0, 10),
      quantity: b.quantity,
      purchasePrice: new Decimal(b.purchasePrice).toFixed(2),
      salePrice: new Decimal(b.salePrice).toFixed(2),
      costValuation: costVal.toFixed(2),
      saleValuation: saleVal.toFixed(2),
    };
  });

  return {
    summary: {
      totalBatches: batches.length,
      totalPieces,
      totalCostValuation: totalCostValuation.toFixed(2),
      totalSaleValuation: totalSaleValuation.toFixed(2),
      potentialGrossMargin: totalSaleValuation.sub(totalCostValuation).toFixed(2),
    },
    items,
  };
}

export async function getTopMedicinesReport(
  actor: AuthenticatedUser,
  query: TopMedicinesQuery,
) {
  const whereSale: Prisma.SaleWhereInput = {
    pharmacyId: actor.pharmacyId,
    status: SaleStatus.COMPLETED,
    ...(query.from || query.to
      ? {
          soldAt: {
            ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
            ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const saleItems = await prisma.saleItem.findMany({
    where: { sale: whereSale },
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

  const map = new Map<
    string,
    {
      medicineId: string;
      brandName: string;
      genericName: string;
      dosageForm: string;
      quantitySold: number;
      revenue: Decimal;
    }
  >();

  for (const it of saleItems) {
    const existing = map.get(it.medicineId);
    const rev = new Decimal(it.lineTotal);
    if (!existing) {
      map.set(it.medicineId, {
        medicineId: it.medicineId,
        brandName: `${it.medicine.brandName} ${it.medicine.strength || ""}`.trim(),
        genericName: it.medicine.genericName,
        dosageForm: it.medicine.dosageForm,
        quantitySold: it.quantity,
        revenue: rev,
      });
    } else {
      existing.quantitySold += it.quantity;
      existing.revenue = existing.revenue.add(rev);
    }
  }

  const items = Array.from(map.values())
    .map((m) => ({
      ...m,
      revenue: m.revenue.toFixed(2),
    }))
    .sort((a, b) => {
      if (query.by === "revenue") {
        return Number(b.revenue) - Number(a.revenue);
      }
      return b.quantitySold - a.quantitySold;
    })
    .slice(0, query.limit);

  return { items };
}

export async function getWastageReport(
  actor: AuthenticatedUser,
  query: ReportDateRangeQuery,
) {
  const where: Prisma.StockMovementWhereInput = {
    pharmacyId: actor.pharmacyId,
    OR: [
      { type: "EXPIRED_WRITEOFF" },
      { type: "ADJUSTMENT", quantityChange: { lt: 0 } },
    ],
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
            ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
          },
        }
      : {}),
  };

  const movements = await prisma.stockMovement.findMany({
    where,
    include: {
      batch: {
        include: {
          medicine: {
            select: {
              brandName: true,
              genericName: true,
              strength: true,
            },
          },
        },
      },
      user: {
        select: { name: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  let totalLossQuantity = 0;
  let totalLossValue = new Decimal(0);

  const items = movements.map((m) => {
    const qtyLost = Math.abs(m.quantityChange);
    const unitCost = new Decimal(m.batch.purchasePrice);
    const lossVal = unitCost.mul(qtyLost);

    totalLossQuantity += qtyLost;
    totalLossValue = totalLossValue.add(lossVal);

    return {
      id: m.id,
      date: m.createdAt.toISOString().slice(0, 10),
      type: m.type,
      medicineName: `${m.batch.medicine.brandName} ${m.batch.medicine.strength || ""}`.trim(),
      batchNo: m.batch.batchNo,
      quantityLost: qtyLost,
      unitCost: unitCost.toFixed(2),
      lossValue: lossVal.toFixed(2),
      reason: m.reason || "—",
      userName: m.user?.name || "System",
    };
  });

  return {
    summary: {
      totalLossQuantity,
      totalLossValue: totalLossValue.toFixed(2),
    },
    items,
  };
}
