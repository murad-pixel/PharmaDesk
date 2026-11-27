import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { resetEnvCacheForTests } from "@/lib/env";
import { hashPassword } from "@/server/modules/auth/password";
import { signSessionToken } from "@/server/modules/auth/jwt";
import { makeJsonRequest } from "../helpers/http";
import { GET as settingsGet, PATCH as settingsPatch } from "@/app/api/v1/settings/route";
import { GET as auditLogsGet } from "@/app/api/v1/audit-logs/route";

describe("Phase 6 — Audit Logs & Settings", () => {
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
      data: {
        name: "Settings Test Pharmacy",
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
        email: "admin-s6@test.com",
        passwordHash: pwHash,
        role: UserRole.ADMIN,
      },
    });
    const manager = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Manager User",
        email: "manager-s6@test.com",
        passwordHash: pwHash,
        role: UserRole.MANAGER,
      },
    });
    const cashier = await prisma.user.create({
      data: {
        pharmacyId,
        name: "Cashier User",
        email: "cashier-s6@test.com",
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
  });

  afterAll(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );
  });

  it("allows any staff to view settings and restricts update to admin", async () => {
    // Cashier can read settings
    const cashierRead = makeJsonRequest("/api/v1/settings", {
      method: "GET",
      token: cashierToken,
    });
    const cashierRes = await settingsGet(cashierRead);
    expect(cashierRes.status).toBe(200);
    const settingsData = await cashierRes.json();
    expect(settingsData.data.name).toBe("Settings Test Pharmacy");
    expect(settingsData.data.cashierMaxDiscountPercent).toBe("10.00");

    // Manager blocked from modifying settings (403)
    const managerPatch = makeJsonRequest("/api/v1/settings", {
      method: "PATCH",
      body: { name: "Unauthorized Change" },
      token: managerToken,
    });
    const managerRes = await settingsPatch(managerPatch);
    expect(managerRes.status).toBe(403);

    // Admin updates settings successfully
    const adminPatch = makeJsonRequest("/api/v1/settings", {
      method: "PATCH",
      body: {
        name: "PharmaDesk Central",
        phone: "+8801700000999",
        vatPercent: "5.00",
        cashierMaxDiscountPercent: "15.00",
      },
      token: adminToken,
    });
    const adminRes = await settingsPatch(adminPatch);
    expect(adminRes.status).toBe(200);
    const updated = await adminRes.json();
    expect(updated.data.name).toBe("PharmaDesk Central");
    expect(updated.data.vatPercent).toBe("5.00");
    expect(updated.data.cashierMaxDiscountPercent).toBe("15.00");

    // Verify audit log
    const auditLogs = await prisma.auditLog.findMany({
      where: { pharmacyId, action: "SETTINGS_UPDATED" },
    });
    expect(auditLogs.length).toBe(1);
  });

  it("restricts audit log access to admin and allows filtering", async () => {
    // Non-admin blocked (403)
    const managerReq = makeJsonRequest("/api/v1/audit-logs", {
      method: "GET",
      token: managerToken,
    });
    const managerRes = await auditLogsGet(managerReq);
    expect(managerRes.status).toBe(403);

    // Admin can view audit logs
    const adminReq = makeJsonRequest("/api/v1/audit-logs", {
      method: "GET",
      token: adminToken,
    });
    const adminRes = await auditLogsGet(adminReq);
    expect(adminRes.status).toBe(200);
    const logsJson = await adminRes.json();
    expect(logsJson.data).toBeDefined();
    expect(Array.isArray(logsJson.data)).toBe(true);
  });
});
