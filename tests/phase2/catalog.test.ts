import { afterAll, beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { resetEnvCacheForTests } from "@/lib/env";
import { hashPassword } from "@/server/modules/auth/password";
import { signSessionToken } from "@/server/modules/auth/jwt";
import {
  GET as categoriesGet,
  POST as categoriesPost,
} from "@/app/api/v1/categories/route";
import {
  GET as medicinesGet,
  POST as medicinesPost,
} from "@/app/api/v1/medicines/route";
import { GET as searchGet } from "@/app/api/v1/medicines/search/route";
import {
  GET as medicineDetailGet,
  PATCH as medicinePatch,
} from "@/app/api/v1/medicines/[id]/route";
import { GET as templateGet } from "@/app/api/v1/medicines/import/template/route";
import { POST as importPreviewPost } from "@/app/api/v1/medicines/import/preview/route";
import { POST as importCommitPost } from "@/app/api/v1/medicines/import/commit/route";
import { makeJsonRequest } from "../helpers/http";
import { SESSION_COOKIE_NAME } from "@/server/modules/auth/jwt";

function makeMultipartRequest(
  path: string,
  file: File,
  token: string,
): Request {
  const formData = new FormData();
  formData.append("file", file);
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      cookie: `${SESSION_COOKIE_NAME}=${token}`,
    },
    body: formData,
  });
}

describe("Phase 2 — Catalog & Excel Import", () => {
  let pharmacyAId: string;
  let pharmacyBId: string;
  let managerAToken: string;
  let cashierAToken: string;

  beforeEach(async () => {
    process.env.DEMO_MODE = "false";
    resetEnvCacheForTests();
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );

    const pharmacyA = await prisma.pharmacy.create({
      data: { name: "Catalog Pharmacy A" },
    });
    const pharmacyB = await prisma.pharmacy.create({
      data: { name: "Catalog Pharmacy B" },
    });
    pharmacyAId = pharmacyA.id;
    pharmacyBId = pharmacyB.id;

    const pwHash = await hashPassword("StrongPass#2026");
    const managerA = await prisma.user.create({
      data: {
        pharmacyId: pharmacyAId,
        name: "Manager A",
        email: "mgr@cat.test",
        passwordHash: pwHash,
        role: UserRole.MANAGER,
      },
    });
    const cashierA = await prisma.user.create({
      data: {
        pharmacyId: pharmacyAId,
        name: "Cashier A",
        email: "cash@cat.test",
        passwordHash: pwHash,
        role: UserRole.CASHIER,
      },
    });

    managerAToken = await signSessionToken({
      sub: managerA.id,
      pharmacyId: pharmacyAId,
      role: UserRole.MANAGER,
      tokenVersion: 0,
    });
    cashierAToken = await signSessionToken({
      sub: cashierA.id,
      pharmacyId: pharmacyAId,
      role: UserRole.CASHIER,
      tokenVersion: 0,
    });
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );
    await prisma.$disconnect();
  });

  it("manages categories & medicines, blocks cashier writes, and isolates tenants", async () => {
    // Cashier cannot create category or medicine
    expect(
      (
        await categoriesPost(
          makeJsonRequest("/api/v1/categories", {
            method: "POST",
            token: cashierAToken,
            body: { name: "Analgesic" },
          }),
        )
      ).status,
    ).toBe(403);

    const catRes = await categoriesPost(
      makeJsonRequest("/api/v1/categories", {
        method: "POST",
        token: managerAToken,
        body: { name: "Analgesic" },
      }),
    );
    expect(catRes.status).toBe(201);
    const catId = (await catRes.json()).data.id as string;

    const catsList = await categoriesGet(
      makeJsonRequest("/api/v1/categories", { token: cashierAToken }),
    );
    expect(catsList.status).toBe(200);
    expect((await catsList.json()).data).toHaveLength(1);

    const medRes = await medicinesPost(
      makeJsonRequest("/api/v1/medicines", {
        method: "POST",
        token: managerAToken,
        body: {
          brandName: "Napa",
          genericName: "Paracetamol",
          manufacturer: "Beximco",
          categoryId: catId,
          strength: "500 mg",
          dosageForm: "TABLET",
          barcode: "8901234567890",
          packSize: 10,
          reorderLevel: 50,
        },
      }),
    );
    expect(medRes.status).toBe(201);
    const medId = (await medRes.json()).data.id as string;

    // Duplicate barcode rejected with 409
    const dupBarcode = await medicinesPost(
      makeJsonRequest("/api/v1/medicines", {
        method: "POST",
        token: managerAToken,
        body: {
          brandName: "Ace",
          genericName: "Paracetamol",
          dosageForm: "TABLET",
          barcode: "8901234567890",
        },
      }),
    );
    expect(dupBarcode.status).toBe(409);

    // Tenant B medicine returns 404 to pharmacy A
    const medB = await prisma.medicine.create({
      data: {
        pharmacyId: pharmacyBId,
        brandName: "ForeignMed",
        genericName: "Unknown",
        dosageForm: "TABLET",
      },
    });
    expect(
      (
        await medicineDetailGet(
          makeJsonRequest(`/api/v1/medicines/${medB.id}`, {
            token: managerAToken,
          }),
          { params: Promise.resolve({ id: medB.id }) },
        )
      ).status,
    ).toBe(404);

    // Soft deactivate works
    const patchRes = await medicinePatch(
      makeJsonRequest(`/api/v1/medicines/${medId}`, {
        method: "PATCH",
        token: managerAToken,
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: medId }) },
    );
    expect(patchRes.status).toBe(200);

    const activeList = await medicinesGet(
      makeJsonRequest("/api/v1/medicines?active=true", { token: cashierAToken }),
    );
    expect((await activeList.json()).data).toHaveLength(0);
  });

  it("rejects oversized, wrong-type, and formula-containing Excel uploads", async () => {
    const templateRes = await templateGet(
      makeJsonRequest("/api/v1/medicines/import/template", {
        token: managerAToken,
      }),
    );
    expect(templateRes.status).toBe(200);

    // Wrong file type (.xlsm / bad bytes)
    const badFile = new File(["not-a-zip"], "evil.xlsm", {
      type: "application/vnd.ms-excel.sheet.macroEnabled.12",
    });
    const badTypeRes = await importPreviewPost(
      makeMultipartRequest(
        "/api/v1/medicines/import/preview",
        badFile,
        managerAToken,
      ),
    );
    expect(badTypeRes.status).toBe(400);

    // Oversized (> 2 MB)
    const bigBuffer = Buffer.alloc(2 * 1024 * 1024 + 10, 0x50);
    const bigFile = new File([bigBuffer], "big.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const bigRes = await importPreviewPost(
      makeMultipartRequest(
        "/api/v1/medicines/import/preview",
        bigFile,
        managerAToken,
      ),
    );
    expect(bigRes.status).toBe(413);

    // Formula injection cell
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Medicines");
    ws.addRow([
      "brandName",
      "genericName",
      "manufacturer",
      "category",
      "strength",
      "dosageForm",
      "barcode",
      "packSize",
      "reorderLevel",
      "isControlled",
    ]);
    ws.addRow([
      "=HYPERLINK(\"http://evil\")",
      "Paracetamol",
      "Beximco",
      "Analgesic",
      "500 mg",
      "TABLET",
      "",
      10,
      20,
      "false",
    ]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const formulaFile = new File([buf], "formula.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const formulaRes = await importPreviewPost(
      makeMultipartRequest(
        "/api/v1/medicines/import/preview",
        formulaFile,
        managerAToken,
      ),
    );
    expect(formulaRes.status).toBe(200);
    const formulaJson = await formulaRes.json();
    expect(formulaJson.data.summary.invalid).toBe(1);
    expect(formulaJson.data.summary.valid).toBe(0);
  });

  it("imports a 500-row sample with duplicates & per-row errors, commits valid rows, and searches < 300ms", async () => {
    // Existing medicine to test duplicate detection
    await prisma.medicine.create({
      data: {
        pharmacyId: pharmacyAId,
        brandName: "Napa",
        genericName: "Paracetamol",
        strength: "500 mg",
        dosageForm: "TABLET",
        barcode: "8900000000001",
      },
    });

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Medicines");
    ws.addRow([
      "brandName",
      "genericName",
      "manufacturer",
      "category",
      "strength",
      "dosageForm",
      "barcode",
      "packSize",
      "reorderLevel",
      "isControlled",
    ]);

    // 1 duplicate of existing DB row
    ws.addRow([
      "Napa",
      "Paracetamol",
      "Beximco",
      "Analgesic",
      "500 mg",
      "TABLET",
      "8900000000001",
      10,
      25,
      "false",
    ]);
    // 2 invalid rows
    ws.addRow([
      "BadFormMed",
      "SomeGeneric",
      "ACME",
      "General",
      "100 mg",
      "tabltt",
      "",
      10,
      10,
      "false",
    ]);
    ws.addRow([
      "",
      "MissingBrand",
      "ACME",
      "General",
      "100 mg",
      "CAPSULE",
      "",
      10,
      10,
      "false",
    ]);

    // 497 valid unique rows -> total 500 rows
    for (let i = 1; i <= 497; i++) {
      ws.addRow([
        `SampleMed-${i}`,
        `Generic-${i}`,
        "Square Pharma",
        i % 2 === 0 ? "Antibiotic" : "Analgesic",
        `${100 + (i % 5) * 50} mg`,
        "TABLET",
        `8910000${String(i).padStart(5, "0")}`,
        10,
        20,
        "false",
      ]);
    }

    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const file = new File([buf], "catalog-500.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    const previewRes = await importPreviewPost(
      makeMultipartRequest(
        "/api/v1/medicines/import/preview",
        file,
        managerAToken,
      ),
    );
    expect(previewRes.status).toBe(200);
    const previewData = (await previewRes.json()).data;
    expect(previewData.summary).toEqual({
      rows: 500,
      valid: 497,
      duplicates: 1,
      invalid: 2,
    });
    expect(previewData.errors).toHaveLength(2);

    const commitRes = await importCommitPost(
      makeJsonRequest("/api/v1/medicines/import/commit", {
        method: "POST",
        token: managerAToken,
        body: { importToken: previewData.importToken },
      }),
    );
    expect(commitRes.status).toBe(200);
    const commitData = (await commitRes.json()).data;
    expect(commitData.inserted).toBe(497);

    // Search benchmark (< 300ms)
    const t0 = performance.now();
    const searchRes = await searchGet(
      makeJsonRequest("/api/v1/medicines/search?q=SampleMed-42", {
        token: cashierAToken,
      }),
    );
    const elapsed = performance.now() - t0;
    expect(searchRes.status).toBe(200);
    const searchData = (await searchRes.json()).data;
    expect(searchData.length).toBeGreaterThan(0);
    expect(searchData[0].brandName).toContain("SampleMed-42");
    expect(elapsed).toBeLessThan(300);
  });
});
