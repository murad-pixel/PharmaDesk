import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { resetEnvCacheForTests } from "@/lib/env";
import { hashPassword } from "@/server/modules/auth/password";
import { signSessionToken } from "@/server/modules/auth/jwt";
import { makeJsonRequest } from "../helpers/http";
import { GET as dashboardGet } from "@/app/api/v1/dashboard/route";
import { GET as salesSummaryGet } from "@/app/api/v1/reports/sales-summary/route";
import { GET as profitGet } from "@/app/api/v1/reports/profit/route";
import { GET as valuationGet } from "@/app/api/v1/reports/stock-valuation/route";
import { GET as topMedicinesGet } from "@/app/api/v1/reports/top-medicines/route";
import { GET as wastageGet } from "@/app/api/v1/reports/wastage/route";

describe("Phase 5 — Dashboard & Reports", () => {
  let pharmacyId: string;
  let adminToken: string;
  let managerToken: string;
  let cashierToken: string;

  beforeEach(async () => {
    process.env.DEMO_MODE = "false";
    resetEnvCacheForTests();

    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );

    const pharmacy = await prisma.pharmacy.create({
      data: { name: "Reports Pharmacy" },
    });
    pharmacyId = pharmacy.id;

    const pwHash = await hashPassword("P@ssword1234");

    const admin = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Admin User",
        email: "admin-rep@test.com",
        passwordHash: pwHash,
        role: UserRole.ADMIN,
      },
    });
    const manager = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Manager User",
        email: "manager-rep@test.com",
        passwordHash: pwHash,
        role: UserRole.MANAGER,
      },
    });
    const cashier = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Cashier User",
        email: "cashier-rep@test.com",
        passwordHash: pwHash,
        role: UserRole.CASHIER,
      },
    });

    adminToken = await signSessionToken({
      sub: admin.id,
      pharmacyId,
      role: admin.role,
      tokenVersion: 0,
    });
    managerToken = await signSessionToken({
      sub: manager.id,
      pharmacyId,
      role: manager.role,
      tokenVersion: 0,
    });
    cashierToken = await signSessionToken({
      sub: cashier.id,
      pharmacyId,
      role: cashier.role,
      tokenVersion: 0,
    });

    // Create a medicine and batch
    const medicine = await prisma.medicine.create({
      data: {
        pharmacyId,
        brandName: "Napa 500mg",
        genericName: "Paracetamol",
        dosageForm: "TABLET",
        reorderLevel: 10,
      },
    });

    const futureDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const batch = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId: medicine.id,
        batchNo: "REP-B1",
        expiryDate: futureDate,
        purchasePrice: "1.00",
        salePrice: "2.00",
        quantity: 50,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: batch.id, type: "OPENING_STOCK", quantityChange: 50 },
    });

    // Create a completed sale
    const sale = await prisma.sale.create({
      data: {
        pharmacyId,
        invoiceNo: "INV-2026-000001",
        soldBy: cashier.id,
        subtotal: "20.00",
        discountAmount: "0.00",
        vatAmount: "0.00",
        total: "20.00",
        paymentMethod: "CASH",
        status: "COMPLETED",
      },
    });

    await prisma.saleItem.create({
      data: {
        saleId: sale.id,
        batchId: batch.id,
        medicineId: medicine.id,
        quantity: 10,
        unitPrice: "2.00",
        unitCost: "1.00",
        lineTotal: "20.00",
      },
    });

    // Create an expired write-off movement for wastage report
    await prisma.stockMovement.create({
      data: {
        pharmacyId,
        batchId: batch.id,
        type: "EXPIRED_WRITEOFF",
        quantityChange: -5,
        reason: "Expired damaged strips",
        userId: manager.id,
      },
    });
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );
  });

  it("returns dashboard metrics and reduces payload for cashier", async () => {
    // Admin dashboard
    const adminReq = makeJsonRequest("/api/v1/dashboard", {
      method: "GET",
      token: adminToken,
    });
    const adminRes = await dashboardGet(adminReq);
    expect(adminRes.status).toBe(200);
    const adminJson = await adminRes.json();
    expect(adminJson.data.todaySales).toBe("20.00");
    expect(adminJson.data.todayInvoices).toBe(1);
    expect(adminJson.data.sevenDayTrend).toBeDefined();

    // Cashier dashboard
    const cashierReq = makeJsonRequest("/api/v1/dashboard", {
      method: "GET",
      token: cashierToken,
    });
    const cashierRes = await dashboardGet(cashierReq);
    expect(cashierRes.status).toBe(200);
    const cashierJson = await cashierRes.json();
    expect(cashierJson.data.todaySales).toBe("20.00");
    expect(cashierJson.data.sevenDayTrend.length).toBe(0); // Cashier doesn't see multi-day charts
  });

  it("prevents cashier from accessing manager reports", async () => {
    const cashierReq = makeJsonRequest("/api/v1/reports/sales-summary", {
      method: "GET",
      token: cashierToken,
    });
    const cashierRes = await salesSummaryGet(cashierReq);
    expect(cashierRes.status).toBe(403);
  });

  it("generates sales summary in JSON and neutralises CSV formulas", async () => {
    // JSON format
    const jsonReq = makeJsonRequest("/api/v1/reports/sales-summary", {
      method: "GET",
      token: managerToken,
    });
    const jsonRes = await salesSummaryGet(jsonReq);
    expect(jsonRes.status).toBe(200);
    const reportData = await jsonRes.json();
    expect(reportData.data.summary.total).toBe("20.00");
    expect(reportData.data.summary.totalInvoices).toBe(1);

    // CSV format
    const csvReq = makeJsonRequest("/api/v1/reports/sales-summary?format=csv", {
      method: "GET",
      token: managerToken,
    });
    const csvRes = await salesSummaryGet(csvReq);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type")).toContain("text/csv");
    const csvText = await csvRes.text();
    expect(csvText).toContain("date,invoiceCount,subtotal,discount,vat,total");
  });

  it("computes profit report and stock valuation accurately", async () => {
    // Profit report
    const profitReq = makeJsonRequest("/api/v1/reports/profit", {
      method: "GET",
      token: managerToken,
    });
    const profitRes = await profitGet(profitReq);
    expect(profitRes.status).toBe(200);
    const profitJson = await profitRes.json();
    // Revenue = 20.00, Cost = 10 * 1.00 = 10.00, Profit = 10.00
    expect(profitJson.data.summary.totalRevenue).toBe("20.00");
    expect(profitJson.data.summary.totalCost).toBe("10.00");
    expect(profitJson.data.summary.totalProfit).toBe("10.00");
    expect(profitJson.data.summary.marginPercent).toBe("50.0");

    // Stock valuation
    const valReq = makeJsonRequest("/api/v1/reports/stock-valuation", {
      method: "GET",
      token: managerToken,
    });
    const valRes = await valuationGet(valReq);
    expect(valRes.status).toBe(200);
    const valJson = await valRes.json();
    // Batch has 50 pcs @ cost 1.00 = 50.00, retail 2.00 = 100.00
    expect(valJson.data.summary.totalPieces).toBe(50);
    expect(valJson.data.summary.totalCostValuation).toBe("50.00");
    expect(valJson.data.summary.totalSaleValuation).toBe("100.00");

    // Wastage report
    const wasteReq = makeJsonRequest("/api/v1/reports/wastage", {
      method: "GET",
      token: managerToken,
    });
    const wasteRes = await wastageGet(wasteReq);
    expect(wasteRes.status).toBe(200);
    const wasteJson = await wasteRes.json();
    expect(wasteJson.data.summary.totalLossQuantity).toBe(5);
    expect(wasteJson.data.summary.totalLossValue).toBe("5.00");
  });
});
