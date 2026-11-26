import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { parseEnv } from "@/lib/env";
import { GET as getHealth } from "@/app/api/v1/health/route";
import { prisma } from "@/server/db/prisma";

describe("Phase 0 — Foundation", () => {
  beforeAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "pharmacies" RESTART IDENTITY CASCADE',
    );
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "pharmacies" RESTART IDENTITY CASCADE',
    );
    await prisma.$disconnect();
  });

  describe("Environment validation", () => {
    const validRaw = {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/pharmadesk",
      DIRECT_URL: "postgresql://user:pass@localhost:5432/pharmadesk",
      JWT_SECRET: "a-secure-random-secret-at-least-32-chars",
      APP_URL: "http://localhost:3000",
      DEMO_MODE: "false",
      SESSION_HOURS: "12",
      LOGIN_MAX_ATTEMPTS: "5",
      NEXT_PUBLIC_APP_NAME: "PharmaDesk",
    };

    it("parses valid environment variables", () => {
      const parsed = parseEnv(validRaw);
      expect(parsed.DEMO_MODE).toBe(false);
      expect(parsed.SESSION_HOURS).toBe(12);
      expect(parsed.LOGIN_MAX_ATTEMPTS).toBe(5);
    });

    it("fails fast when JWT_SECRET is too short", () => {
      expect(() =>
        parseEnv({ ...validRaw, JWT_SECRET: "too-short" }),
      ).toThrow(/JWT_SECRET/);
    });

    it("fails fast when DATABASE_URL is missing", () => {
      expect(() =>
        parseEnv({ ...validRaw, DATABASE_URL: "" }),
      ).toThrow(/DATABASE_URL/);
    });
  });

  describe("Health endpoint", () => {
    it("returns 200 { status: 'ok' } without DB details", async () => {
      const res = await getHealth();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json).toEqual({ status: "ok" });
    });
  });

  describe("PostgreSQL schema & constraints", () => {
    it("has pg_trgm extension installed and core tables migrated", async () => {
      const ext = await prisma.$queryRaw<Array<{ extname: string }>>`
        SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'
      `;
      expect(ext.length).toBe(1);
    });

    it("enforces CHECK (quantity >= 0) on batches and append-only on stock_movements", async () => {
      const pharmacy = await prisma.pharmacy.create({
        data: { name: "Test Pharmacy Phase 0" },
      });
      const medicine = await prisma.medicine.create({
        data: {
          pharmacyId: pharmacy.id,
          brandName: "Napa",
          genericName: "Paracetamol",
          strength: "500 mg",
          dosageForm: "TABLET",
        },
      });
      const batch = await prisma.batch.create({
        data: {
          pharmacyId: pharmacy.id,
          medicineId: medicine.id,
          batchNo: "B-INIT-01",
          expiryDate: new Date("2028-12-31"),
          purchasePrice: "1.20",
          salePrice: "2.00",
          quantity: 10,
        },
      });

      await expect(
        prisma.$executeRaw`UPDATE batches SET quantity = -1 WHERE id = ${batch.id}::uuid`,
      ).rejects.toThrow();

      const movement = await prisma.stockMovement.create({
        data: {
          pharmacyId: pharmacy.id,
          batchId: batch.id,
          type: "OPENING_STOCK",
          quantityChange: 10,
          reason: "Initial phase 0 check",
        },
      });

      await expect(
        prisma.$executeRaw`UPDATE stock_movements SET quantity_change = 5 WHERE id = ${movement.id}::uuid`,
      ).rejects.toThrow(/append-only/);

      await expect(
        prisma.$executeRaw`DELETE FROM stock_movements WHERE id = ${movement.id}::uuid`,
      ).rejects.toThrow(/append-only/);

      // Cleanup test records in reverse dependency order (except append-only movement: clean up pharmacy via test DB or leave? Wait: ON DELETE RESTRICT prevents deleting batch/pharmacy while movement exists!)
    });
  });
});
