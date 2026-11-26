import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import { checkRateLimit } from "@/server/middleware/rate-limit";
import { truncateIp } from "@/server/lib/logger";
import {
  assertNotDemoRestricted,
  type AuthenticatedUser,
} from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import {
  hashPassword,
  validatePasswordPolicy,
  verifyPassword,
} from "./password";
import { signSessionToken } from "./jwt";
import type { ChangePasswordInput, LoginInput } from "./auth.schema";

const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

export async function loginWithEmail(
  input: LoginInput,
  clientIp: string,
): Promise<{
  token: string;
  user: { id: string; name: string; email: string; role: string; pharmacyId: string };
}> {
  const env = getEnv();
  const normalizedEmail = input.email.toLowerCase();
  const truncIp = truncateIp(clientIp);

  await checkRateLimit({
    key: `login:${truncIp}:${normalizedEmail}`,
    limit: env.LOGIN_MAX_ATTEMPTS,
    windowMs: LOCKOUT_WINDOW_MS,
  });

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError(
      429,
      "ACCOUNT_LOCKED",
      "Account temporarily locked due to too many failed attempts",
    );
  }

  const passwordValid = await verifyPassword(
    input.password,
    user?.passwordHash,
  );

  if (!user || !user.isActive || !passwordValid) {
    if (user) {
      const nextCount = user.failedLoginCount + 1;
      const shouldLock = nextCount >= env.LOGIN_MAX_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: nextCount,
          lockedUntil: shouldLock
            ? new Date(Date.now() + LOCKOUT_WINDOW_MS)
            : null,
        },
      });

      await recordAuditLog(prisma, {
        pharmacyId: user.pharmacyId,
        userId: null,
        action: shouldLock ? "LOGIN_LOCKED" : "LOGIN_FAILED",
        entityType: "user",
        entityId: user.id,
        metadata: { email: normalizedEmail, ip: truncIp },
      });

      if (shouldLock) {
        throw new AppError(
          429,
          "ACCOUNT_LOCKED",
          "Account temporarily locked due to too many failed attempts",
        );
      }
    }

    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Email or password is incorrect",
    );
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
    select: {
      id: true,
      pharmacyId: true,
      name: true,
      email: true,
      role: true,
      tokenVersion: true,
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: updated.pharmacyId,
    userId: updated.id,
    action: "LOGIN_SUCCESS",
    entityType: "user",
    entityId: updated.id,
    metadata: { ip: truncIp },
  });

  const token = await signSessionToken({
    sub: updated.id,
    pharmacyId: updated.pharmacyId,
    role: updated.role,
    tokenVersion: updated.tokenVersion,
  });

  return {
    token,
    user: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      pharmacyId: updated.pharmacyId,
    },
  };
}

export async function changeOwnPassword(
  actor: AuthenticatedUser,
  input: ChangePasswordInput,
): Promise<string> {
  assertNotDemoRestricted(actor);

  const policyError = validatePasswordPolicy(input.newPassword);
  if (policyError) {
    throw new AppError(400, "VALIDATION_ERROR", policyError, [
      { field: "newPassword", issue: policyError },
    ]);
  }

  const user = await prisma.user.findFirst({
    where: { id: actor.id, pharmacyId: actor.pharmacyId },
  });
  if (!user || !user.isActive) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Current password is incorrect",
      [{ field: "currentPassword", issue: "Incorrect current password" }],
    );
  }

  const newHash = await hashPassword(input.newPassword);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: newHash,
      tokenVersion: { increment: 1 },
    },
    select: {
      id: true,
      pharmacyId: true,
      role: true,
      tokenVersion: true,
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "PASSWORD_CHANGED",
    entityType: "user",
    entityId: actor.id,
  });

  return signSessionToken({
    sub: updated.id,
    pharmacyId: updated.pharmacyId,
    role: updated.role,
    tokenVersion: updated.tokenVersion,
  });
}
