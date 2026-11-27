import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { resetEnvCacheForTests } from "@/lib/env";
import { hashPassword } from "@/server/modules/auth/password";
import { signSessionToken } from "@/server/modules/auth/jwt";
import { makeJsonRequest } from "../helpers/http";
import { GET as suppliersGet, POST as suppliersPost } from "@/app/api/v1/suppliers/route";
import { GET as purchasesGet, POST as purchasesPost } from "@/app/api/v1/purchases/route";
import { GET as purchaseDetailGet } from "@/app/api/v1/purchases/[id]/route";
import { PATCH as purchasePaymentPatch } from "@/app/api/v1/purchases/[id]/payment/route";
import { GET as batchesGet } from "@/app/api/v1/batches/route";
import { GET as batchMovementsGet } from "@/app/api/v1/batches/[id]/movements/route";
import { POST as adjustmentsPost } from "@/app/api/v1/inventory/adjustments/route";
import { POST as writeOffPost } from "@/app/api/v1/inventory/writeoff-expired/route";
import { GET as alertSummaryGet } from "@/app/api/v1/inventory/alerts/summary/route";
import { GET as consistencyCheckGet } from "@/app/api/v1/inventory/consistency-check/route";

describe("Phase 3 — Stock & Purchasing", () => {
  let pharmacyId: string;
  let adminToken: string;
  let managerToken: string;
  let cashierToken: string;
  let medicineId: string;

  beforeEach(async () => {
    process.env.DEMO_MODE = "false";
    resetEnvCacheForTests();

    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );

    const pharmacy = await prisma.pharmacy.create({
      data: { name: "Test Pharmacy Phase 3" },
    });
    pharmacyId = pharmacy.id;

    const pwHash = await hashPassword("P@ssword1234");

    const admin = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Admin User",
        email: "admin-p3@test.com",
        passwordHash: pwHash,
        role: UserRole.ADMIN,
      },
    });
    const manager = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Manager User",
        email: "manager-p3@test.com",
        passwordHash: pwHash,
        role: UserRole.MANAGER,
      },
    });
    const cashier = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Cashier User",
        email: "cashier-p3@test.com",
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

    const medicine = await prisma.medicine.create({
      data: {
        pharmacyId,
        brandName: "Napa Extra",
        genericName: "Paracetamol + Caffeine",
        dosageForm: "TABLET",
        reorderLevel: 50,
      },
    });
    medicineId = medicine.id;
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );
  });

  it("manages suppliers and prevents cashier write access", async () => {
    // Cashier blocked from creating supplier
    const cashierReq = makeJsonRequest("/api/v1/suppliers", {
      method: "POST",
      body: { name: "Square Pharma" },
      token: cashierToken,
    });
    const cashierRes = await suppliersPost(cashierReq);
    expect(cashierRes.status).toBe(403);

    // Manager can create supplier
    const createReq = makeJsonRequest("/api/v1/suppliers", {
      method: "POST",
      body: { name: "Square Pharmaceuticals", phone: "01711000000", address: "Dhaka" },
      token: managerToken,
    });
    const createRes = await suppliersPost(createReq);
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.data.name).toBe("Square Pharmaceuticals");

    // List suppliers
    const listReq = makeJsonRequest("/api/v1/suppliers", {
      method: "GET",
      token: managerToken,
    });
    const listRes = await suppliersGet(listReq);
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.data.length).toBe(1);
  });

  it("receives stock via purchase, creates batches, and records stock movements", async () => {
    const supplier = await prisma.supplier.create({
      data: { pharmacyId, name: "Beximco Pharma" },
    });

    const futureDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const purchaseReq = makeJsonRequest("/api/v1/purchases", {
      method: "POST",
      body: {
        supplierId: supplier.id,
        supplierInvoiceNo: "INV-1001",
        purchaseDate: "2026-11-20",
        paidAmount: "100.00",
        items: [
          {
            medicineId,
            batchNo: "B2601",
            expiryDate: futureDate,
            quantity: 200,
            unitCost: "1.20",
            salePrice: "2.00",
          },
        ],
      },
      token: managerToken,
    });

    const purchaseRes = await purchasesPost(purchaseReq);
    expect(purchaseRes.status).toBe(201);
    const purchaseJson = await purchaseRes.json();
    expect(purchaseJson.data.totalAmount).toBe("240.00");
    expect(purchaseJson.data.items.length).toBe(1);

    const batchId = purchaseJson.data.items[0].batch.id;

    // Verify batch quantity is 200
    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    expect(batch?.quantity).toBe(200);

    // Verify stock movements ledger
    const ledgerReq = makeJsonRequest(`/api/v1/batches/${batchId}/movements`, {
      method: "GET",
      token: managerToken,
    });
    const ledgerRes = await batchMovementsGet(ledgerReq, {
      params: Promise.resolve({ id: batchId }),
    });
    expect(ledgerRes.status).toBe(200);
    const ledgerJson = await ledgerRes.json();
    expect(ledgerJson.data.movements.length).toBe(1);
    expect(ledgerJson.data.movements[0].type).toBe("PURCHASE");
    expect(ledgerJson.data.movements[0].quantityChange).toBe(200);

    // Verify consistency check
    const checkReq = makeJsonRequest("/api/v1/inventory/consistency-check", {
      method: "GET",
      token: adminToken,
    });
    const checkRes = await consistencyCheckGet(checkReq);
    expect(checkRes.status).toBe(200);
    const checkJson = await checkRes.json();
    expect(checkJson.data.ok).toBe(true);
    expect(checkJson.data.discrepancies.length).toBe(0);
  });

  it("handles stock adjustments and rejects negative stock", async () => {
    const futureDate = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);
    const batch = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "ADJ-01",
        expiryDate: futureDate,
        purchasePrice: "1.00",
        salePrice: "2.00",
        quantity: 50,
      },
    });
    await prisma.stockMovement.create({
      data: {
        pharmacyId,
        batchId: batch.id,
        type: "OPENING_STOCK",
        quantityChange: 50,
      },
    });

    // Valid adjustment: -10 for damage
    const adjReq = makeJsonRequest("/api/v1/inventory/adjustments", {
      method: "POST",
      body: {
        batchId: batch.id,
        quantityChange: -10,
        reason: "Damaged box during shelf rearrangement",
      },
      token: managerToken,
    });
    const adjRes = await adjustmentsPost(adjReq);
    expect(adjRes.status).toBe(200);

    const updatedBatch = await prisma.batch.findUnique({ where: { id: batch.id } });
    expect(updatedBatch?.quantity).toBe(40);

    // Invalid adjustment: -100 (exceeds available 40)
    const badAdjReq = makeJsonRequest("/api/v1/inventory/adjustments", {
      method: "POST",
      body: {
        batchId: batch.id,
        quantityChange: -100,
        reason: "Excessive reduction that exceeds current stock",
      },
      token: managerToken,
    });
    const badAdjRes = await adjustmentsPost(badAdjReq);
    expect(badAdjRes.status).toBe(409);
  });

  it("writes off expired batches and logs audit entry", async () => {
    const pastDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const batch = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "EXP-01",
        expiryDate: pastDate,
        purchasePrice: "1.50",
        salePrice: "2.50",
        quantity: 30,
      },
    });
    await prisma.stockMovement.create({
      data: {
        pharmacyId,
        batchId: batch.id,
        type: "OPENING_STOCK",
        quantityChange: 30,
      },
    });

    const writeOffReq = makeJsonRequest("/api/v1/inventory/writeoff-expired", {
      method: "POST",
      body: {
        batchIds: [batch.id],
        reason: "Routine expired drug destruction protocol",
      },
      token: managerToken,
    });
    const writeOffRes = await writeOffPost(writeOffReq);
    expect(writeOffRes.status).toBe(200);

    const updatedBatch = await prisma.batch.findUnique({ where: { id: batch.id } });
    expect(updatedBatch?.quantity).toBe(0);

    // Verify movements include EXPIRED_WRITEOFF
    const movements = await prisma.stockMovement.findMany({
      where: { batchId: batch.id },
      orderBy: { createdAt: "desc" },
    });
    expect(movements[0].type).toBe("EXPIRED_WRITEOFF");
    expect(movements[0].quantityChange).toBe(-30);
  });
});
