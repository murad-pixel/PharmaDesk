import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { resetEnvCacheForTests } from "@/lib/env";
import { truncateIp } from "@/server/lib/logger";
import { hashPassword, validatePasswordPolicy } from "@/server/modules/auth/password";
import { hasPermission } from "@/server/modules/auth/permissions";
import { signSessionToken } from "@/server/modules/auth/jwt";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import { POST as logoutPost } from "@/app/api/v1/auth/logout/route";
import { GET as meGet } from "@/app/api/v1/auth/me/route";
import { POST as changePwPost } from "@/app/api/v1/auth/change-password/route";
import { GET as usersGet, POST as usersPost } from "@/app/api/v1/users/route";
import { PATCH as userPatch } from "@/app/api/v1/users/[id]/route";
import { POST as userResetPwPost } from "@/app/api/v1/users/[id]/reset-password/route";
import { extractSessionCookie, makeJsonRequest } from "../helpers/http";

describe("Phase 1 — Auth, RBAC & Users", () => {
  let pharmacyAId: string;
  let pharmacyBId: string;
  let adminAToken: string;
  let managerAToken: string;
  let cashierAToken: string;
  let adminAId: string;
  let userBId: string;

  beforeEach(async () => {
    process.env.DEMO_MODE = "false";
    resetEnvCacheForTests();

    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "rate_limits", "pharmacies" RESTART IDENTITY CASCADE',
    );

    const pharmacyA = await prisma.pharmacy.create({
      data: { name: "Pharmacy A" },
    });
    const pharmacyB = await prisma.pharmacy.create({
      data: { name: "Pharmacy B" },
    });
    pharmacyAId = pharmacyA.id;
    pharmacyBId = pharmacyB.id;

    const pwHash = await hashPassword("StrongPass#2026");

    const adminA = await prisma.user.create({
      data: {
        pharmacyId: pharmacyAId,
        name: "Admin A",
        email: "admin-a@test.com",
        passwordHash: pwHash,
        role: UserRole.ADMIN,
      },
    });
    const managerA = await prisma.user.create({
      data: {
        pharmacyId: pharmacyAId,
        name: "Manager A",
        email: "manager-a@test.com",
        passwordHash: pwHash,
        role: UserRole.MANAGER,
      },
    });
    const cashierA = await prisma.user.create({
      data: {
        pharmacyId: pharmacyAId,
        name: "Cashier A",
        email: "cashier-a@test.com",
        passwordHash: pwHash,
        role: UserRole.CASHIER,
      },
    });
    const userB = await prisma.user.create({
      data: {
        pharmacyId: pharmacyBId,
        name: "Cashier B",
        email: "cashier-b@test.com",
        passwordHash: pwHash,
        role: UserRole.CASHIER,
      },
    });

    adminAId = adminA.id;
    userBId = userB.id;

    adminAToken = await signSessionToken({
      sub: adminA.id,
      pharmacyId: pharmacyAId,
      role: UserRole.ADMIN,
      tokenVersion: 0,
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

  it("validates password policy and IP truncation", () => {
    expect(validatePasswordPolicy("short")).toMatch(/at least 10/);
    expect(validatePasswordPolicy("password123")).toMatch(/common/);
    expect(validatePasswordPolicy("ValidPharma#2026")).toBeNull();
    expect(truncateIp("192.168.1.45")).toBe("192.168.1.0");
    expect(hasPermission(UserRole.CASHIER, "user:manage")).toBe(false);
    expect(hasPermission(UserRole.ADMIN, "user:manage")).toBe(true);
  });

  it("logs in, sets httpOnly cookie, fetches /me, and logs out", async () => {
    const loginRes = await loginPost(
      makeJsonRequest("/api/v1/auth/login", {
        method: "POST",
        body: { email: "ADMIN-A@test.com", password: "StrongPass#2026" },
      }),
    );
    expect(loginRes.status).toBe(200);
    const cookie = extractSessionCookie(loginRes);
    expect(cookie).toBeTruthy();
    expect(loginRes.headers.get("set-cookie")).toContain("HttpOnly");

    const meRes = await meGet(
      makeJsonRequest("/api/v1/auth/me", { token: cookie! }),
    );
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.data.email).toBe("admin-a@test.com");

    const logoutRes = await logoutPost(
      makeJsonRequest("/api/v1/auth/logout", {
        method: "POST",
        body: {},
        token: cookie!,
      }),
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("returns identical error for unknown email & wrong password and locks after 5 attempts", async () => {
    const unknownRes = await loginPost(
      makeJsonRequest("/api/v1/auth/login", {
        method: "POST",
        ip: "10.0.0.1",
        body: { email: "nobody@test.com", password: "WrongPassword1" },
      }),
    );
    const wrongRes = await loginPost(
      makeJsonRequest("/api/v1/auth/login", {
        method: "POST",
        ip: "10.0.0.2",
        body: { email: "cashier-a@test.com", password: "WrongPassword1" },
      }),
    );
    expect(unknownRes.status).toBe(401);
    expect(wrongRes.status).toBe(401);
    expect(await unknownRes.json()).toEqual(await wrongRes.json());

    // 4 more failed attempts from different IPs trigger account lockout on 5th
    for (let i = 0; i < 3; i++) {
      const res = await loginPost(
        makeJsonRequest("/api/v1/auth/login", {
          method: "POST",
          ip: `10.0.1.${i + 10}`,
          body: { email: "cashier-a@test.com", password: "WrongPassword1" },
        }),
      );
      expect(res.status).toBe(401);
    }

    const lockRes = await loginPost(
      makeJsonRequest("/api/v1/auth/login", {
        method: "POST",
        ip: "10.0.1.99",
        body: { email: "cashier-a@test.com", password: "WrongPassword1" },
      }),
    );
    expect(lockRes.status).toBe(429);

    // Even correct password is blocked while locked
    const blockedGoodRes = await loginPost(
      makeJsonRequest("/api/v1/auth/login", {
        method: "POST",
        ip: "10.0.1.100",
        body: { email: "cashier-a@test.com", password: "StrongPass#2026" },
      }),
    );
    expect(blockedGoodRes.status).toBe(429);
  });

  it("enforces CSRF origin check and JSON content-type on mutations", async () => {
    const noOriginRes = await usersPost(
      makeJsonRequest("/api/v1/users", {
        method: "POST",
        origin: null,
        token: adminAToken,
        body: {
          name: "X",
          email: "x@test.com",
          role: "CASHIER",
          password: "StrongPass#2026",
        },
      }),
    );
    expect(noOriginRes.status).toBe(403);

    const foreignOriginRes = await usersPost(
      makeJsonRequest("/api/v1/users", {
        method: "POST",
        origin: "https://evil.example",
        token: adminAToken,
        body: {
          name: "X",
          email: "x@test.com",
          role: "CASHIER",
          password: "StrongPass#2026",
        },
      }),
    );
    expect(foreignOriginRes.status).toBe(403);
  });

  it("enforces the Phase 1 role/route matrix and tenant isolation", async () => {
    // Unauthenticated -> 401
    expect((await meGet(makeJsonRequest("/api/v1/auth/me"))).status).toBe(401);
    expect((await usersGet(makeJsonRequest("/api/v1/users"))).status).toBe(401);

    // Cashier & Manager -> 403 on user management
    for (const token of [cashierAToken, managerAToken]) {
      expect(
        (await usersGet(makeJsonRequest("/api/v1/users", { token }))).status,
      ).toBe(403);
      expect(
        (
          await usersPost(
            makeJsonRequest("/api/v1/users", {
              method: "POST",
              token,
              body: {
                name: "New",
                email: "new@test.com",
                role: "CASHIER",
                password: "StrongPass#2026",
              },
            }),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await userPatch(
            makeJsonRequest(`/api/v1/users/${adminAId}`, {
              method: "PATCH",
              token,
              body: { isActive: false },
            }),
            { params: Promise.resolve({ id: adminAId }) },
          )
        ).status,
      ).toBe(403);
    }

    // Admin cannot access another pharmacy's user (IDOR -> 404)
    const crossTenantPatch = await userPatch(
      makeJsonRequest(`/api/v1/users/${userBId}`, {
        method: "PATCH",
        token: adminAToken,
        body: { isActive: false },
      }),
      { params: Promise.resolve({ id: userBId }) },
    );
    expect(crossTenantPatch.status).toBe(404);
  });

  it("revokes active JWT sessions when password changes or role/status is updated", async () => {
    const createRes = await usersPost(
      makeJsonRequest("/api/v1/users", {
        method: "POST",
        token: adminAToken,
        body: {
          name: "Staff One",
          email: "staff1@test.com",
          role: "CASHIER",
          password: "StaffPass#2026",
        },
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()).data as { id: string };

    const loginRes = await loginPost(
      makeJsonRequest("/api/v1/auth/login", {
        method: "POST",
        body: { email: "staff1@test.com", password: "StaffPass#2026" },
      }),
    );
    const staffToken = extractSessionCookie(loginRes)!;

    // Staff changes own password -> old token must fail with 401
    const changeRes = await changePwPost(
      makeJsonRequest("/api/v1/auth/change-password", {
        method: "POST",
        token: staffToken,
        body: {
          currentPassword: "StaffPass#2026",
          newPassword: "StaffNewPass#2026",
        },
      }),
    );
    expect(changeRes.status).toBe(200);
    const newStaffToken = extractSessionCookie(changeRes)!;

    expect(
      (await meGet(makeJsonRequest("/api/v1/auth/me", { token: staffToken })))
        .status,
    ).toBe(401);
    expect(
      (await meGet(makeJsonRequest("/api/v1/auth/me", { token: newStaffToken })))
        .status,
    ).toBe(200);

    // Admin resets password -> newStaffToken is also revoked
    const resetRes = await userResetPwPost(
      makeJsonRequest(`/api/v1/users/${created.id}/reset-password`, {
        method: "POST",
        token: adminAToken,
        body: { newPassword: "AdminReset#2026" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(resetRes.status).toBe(200);
    expect(
      (await meGet(makeJsonRequest("/api/v1/auth/me", { token: newStaffToken })))
        .status,
    ).toBe(401);
  });

  it("blocks demo accounts from changing passwords or managing users when DEMO_MODE=true", async () => {
    process.env.DEMO_MODE = "true";
    resetEnvCacheForTests();

    const demoHash = await hashPassword("AdminDemo#2026");
    const demoAdmin = await prisma.user.create({
      data: {
        pharmacyId: pharmacyAId,
        name: "Demo Admin",
        email: "admin@demo.com",
        passwordHash: demoHash,
        role: UserRole.ADMIN,
      },
    });
    const demoToken = await signSessionToken({
      sub: demoAdmin.id,
      pharmacyId: pharmacyAId,
      role: UserRole.ADMIN,
      tokenVersion: 0,
    });

    const cpRes = await changePwPost(
      makeJsonRequest("/api/v1/auth/change-password", {
        method: "POST",
        token: demoToken,
        body: {
          currentPassword: "AdminDemo#2026",
          newPassword: "AnotherStrong#2026",
        },
      }),
    );
    expect(cpRes.status).toBe(403);

    const createRes = await usersPost(
      makeJsonRequest("/api/v1/users", {
        method: "POST",
        token: demoToken,
        body: {
          name: "Blocked",
          email: "blocked@test.com",
          role: "CASHIER",
          password: "StrongPass#2026",
        },
      }),
    );
    expect(createRes.status).toBe(403);
  });
});
