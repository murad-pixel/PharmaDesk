import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { resetEnvCacheForTests } from "@/lib/env";
import { hashPassword } from "@/server/modules/auth/password";
import { signSessionToken } from "@/server/modules/auth/jwt";
import { makeJsonRequest } from "../helpers/http";
import { GET as salesGet, POST as salesPost } from "@/app/api/v1/sales/route";
import { GET as saleDetailGet } from "@/app/api/v1/sales/[id]/route";
import { POST as saleVoidPost } from "@/app/api/v1/sales/[id]/void/route";

describe("Phase 4 — POS & Sales", () => {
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
      data: {
        name: "POS Test Pharmacy",
        vatPercent: "0.00",
        cashierMaxDiscountPercent: "10.00",
      },
    });
    pharmacyId = pharmacy.id;

    const pwHash = await hashPassword("P@ssword1234");

    const admin = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Admin User",
        email: "admin-pos@test.com",
        passwordHash: pwHash,
        role: UserRole.ADMIN,
      },
    });
    const manager = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Manager User",
        email: "manager-pos@test.com",
        passwordHash: pwHash,
        role: UserRole.MANAGER,
      },
    });
    const cashier = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Cashier User",
        email: "cashier-pos@test.com",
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
        brandName: "Ace Plus",
        genericName: "Paracetamol + Caffeine",
        dosageForm: "TABLET",
        reorderLevel: 20,
      },
    });
    medicineId = medicine.id;
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );
  });

  it("allocates stock using FEFO and spans multiple batches in expiry order", async () => {
    const expBatch1 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    const expBatch2 = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000); // 180 days

    const b1 = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-EARLY",
        expiryDate: expBatch1,
        purchasePrice: "1.00",
        salePrice: "2.00",
        quantity: 10,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: b1.id, type: "OPENING_STOCK", quantityChange: 10 },
    });

    const b2 = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-LATER",
        expiryDate: expBatch2,
        purchasePrice: "1.20",
        salePrice: "2.50",
        quantity: 20,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: b2.id, type: "OPENING_STOCK", quantityChange: 20 },
    });

    // Sell 15 items: should take 10 from BATCH-EARLY and 5 from BATCH-LATER
    const saleReq = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 15 }],
        paymentMethod: "CASH",
        amountReceived: "50.00",
      },
      token: cashierToken,
    });

    const saleRes = await salesPost(saleReq);
    expect(saleRes.status).toBe(201);
    const saleJson = await saleRes.json();

    // 10 @ 2.00 = 20.00, 5 @ 2.50 = 12.50 -> subtotal = 32.50
    expect(saleJson.data.subtotal).toBe("32.50");
    expect(saleJson.data.total).toBe("32.50");
    expect(saleJson.data.change).toBe("17.50");
    expect(saleJson.data.invoiceNo).toMatch(/^INV-\d{4}-\d{6}$/);

    // Verify batch remaining quantities
    const updatedB1 = await prisma.batch.findUnique({ where: { id: b1.id } });
    const updatedB2 = await prisma.batch.findUnique({ where: { id: b2.id } });
    expect(updatedB1?.quantity).toBe(0);
    expect(updatedB2?.quantity).toBe(15);
  });

  it("blocks sales from expired batches even if quantity is present", async () => {
    const expiredDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const expiredBatch = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-EXPIRED",
        expiryDate: expiredDate,
        purchasePrice: "1.00",
        salePrice: "2.00",
        quantity: 50,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: expiredBatch.id, type: "OPENING_STOCK", quantityChange: 50 },
    });

    const saleReq = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 5 }],
      },
      token: cashierToken,
    });

    const saleRes = await salesPost(saleReq);
    expect(saleRes.status).toBe(409);
    const errJson = await saleRes.json();
    expect(errJson.error.code).toBe("INSUFFICIENT_STOCK");
  });

  it("enforces cashier discount limit and allows manager higher discount", async () => {
    const futureDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const b = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-DISCOUNT",
        expiryDate: futureDate,
        purchasePrice: "10.00",
        salePrice: "20.00",
        quantity: 20,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: b.id, type: "OPENING_STOCK", quantityChange: 20 },
    });

    // Cashier attempts 15% discount (limit is 10%)
    const badCashierReq = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 2 }],
        discount: { type: "PERCENT", value: "15" },
      },
      token: cashierToken,
    });
    const badCashierRes = await salesPost(badCashierReq);
    expect(badCashierRes.status).toBe(403);

    // Manager gives 15% discount (allowed)
    const managerReq = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 2 }],
        discount: { type: "PERCENT", value: "15" },
      },
      token: managerToken,
    });
    const managerRes = await salesPost(managerReq);
    expect(managerRes.status).toBe(201);
    const managerJson = await managerRes.json();
    // 2 * 20 = 40. 15% of 40 = 6.00. total = 34.00
    expect(managerJson.data.discountAmount).toBe("6.00");
    expect(managerJson.data.total).toBe("34.00");
  });

  it("ensures idempotency via clientRequestId", async () => {
    const futureDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const b = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-IDEM",
        expiryDate: futureDate,
        purchasePrice: "5.00",
        salePrice: "10.00",
        quantity: 20,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: b.id, type: "OPENING_STOCK", quantityChange: 20 },
    });

    const clientRequestId = crypto.randomUUID();

    const req1 = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 2 }],
        clientRequestId,
      },
      token: cashierToken,
    });
    const res1 = await salesPost(req1);
    expect(res1.status).toBe(201);
    const json1 = await res1.json();

    // Duplicate request with same clientRequestId
    const req2 = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 2 }],
        clientRequestId,
      },
      token: cashierToken,
    });
    const res2 = await salesPost(req2);
    expect([200, 201]).toContain(res2.status);
    const json2 = await res2.json();

    expect(json1.data.id).toBe(json2.data.id);
    expect(json1.data.invoiceNo).toBe(json2.data.invoiceNo);

    // Stock was deducted only once: 20 - 2 = 18
    const updated = await prisma.batch.findUnique({ where: { id: b.id } });
    expect(updated?.quantity).toBe(18);
  });

  it("voids a sale, restores exact batches, and prevents cashier from voiding", async () => {
    const futureDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const b = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-VOID",
        expiryDate: futureDate,
        purchasePrice: "5.00",
        salePrice: "10.00",
        quantity: 10,
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: b.id, type: "OPENING_STOCK", quantityChange: 10 },
    });

    const saleReq = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: {
        items: [{ medicineId, quantity: 4 }],
      },
      token: cashierToken,
    });
    const saleRes = await salesPost(saleReq);
    const saleJson = await saleRes.json();
    const saleId = saleJson.data.id;

    // Batch quantity should now be 6
    let currentBatch = await prisma.batch.findUnique({ where: { id: b.id } });
    expect(currentBatch?.quantity).toBe(6);

    // Cashier attempt to void is forbidden (403)
    const cashierVoidReq = makeJsonRequest(`/api/v1/sales/${saleId}/void`, {
      method: "POST",
      body: { reason: "Customer changed mind" },
      token: cashierToken,
    });
    const cashierVoidRes = await saleVoidPost(cashierVoidReq, {
      params: Promise.resolve({ id: saleId }),
    });
    expect(cashierVoidRes.status).toBe(403);

    // Manager voids successfully
    const managerVoidReq = makeJsonRequest(`/api/v1/sales/${saleId}/void`, {
      method: "POST",
      body: { reason: "Customer changed mind immediately at counter" },
      token: managerToken,
    });
    const managerVoidRes = await saleVoidPost(managerVoidReq, {
      params: Promise.resolve({ id: saleId }),
    });
    expect(managerVoidRes.status).toBe(200);

    // Stock is restored to 10
    currentBatch = await prisma.batch.findUnique({ where: { id: b.id } });
    expect(currentBatch?.quantity).toBe(10);

    // Repeat void should return 409 ALREADY_VOIDED
    const repeatVoidReq = makeJsonRequest(`/api/v1/sales/${saleId}/void`, {
      method: "POST",
      body: { reason: "Customer changed mind immediately at counter" },
      token: managerToken,
    });
    const repeatVoidRes = await saleVoidPost(repeatVoidReq, {
      params: Promise.resolve({ id: saleId }),
    });
    expect(repeatVoidRes.status).toBe(409);
  });

  it("handles concurrent sales of the last unit so exactly one succeeds", async () => {
    const futureDate = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    const b = await prisma.batch.create({
      data: {
        pharmacyId,
        medicineId,
        batchNo: "BATCH-LAST-UNIT",
        expiryDate: futureDate,
        purchasePrice: "5.00",
        salePrice: "10.00",
        quantity: 1, // only 1 unit in stock!
      },
    });
    await prisma.stockMovement.create({
      data: { pharmacyId, batchId: b.id, type: "OPENING_STOCK", quantityChange: 1 },
    });

    const reqA = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: { items: [{ medicineId, quantity: 1 }] },
      token: cashierToken,
    });
    const reqB = makeJsonRequest("/api/v1/sales", {
      method: "POST",
      body: { items: [{ medicineId, quantity: 1 }] },
      token: cashierToken,
    });

    // Run in parallel
    const [resA, resB] = await Promise.all([salesPost(reqA), salesPost(reqB)]);

    const statuses = [resA.status, resB.status];
    expect(statuses).toContain(201);
    expect(statuses).toContain(409);

    // Quantity should never be negative, exactly 0
    const finalBatch = await prisma.batch.findUnique({ where: { id: b.id } });
    expect(finalBatch?.quantity).toBe(0);
  });
});
