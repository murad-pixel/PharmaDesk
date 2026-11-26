import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import {
  assertNotDemoRestricted,
  type AuthenticatedUser,
} from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import {
  hashPassword,
  validatePasswordPolicy,
} from "@/server/modules/auth/password";
import type {
  CreateUserInput,
  ListUsersQuery,
  ResetPasswordInput,
  UpdateUserInput,
} from "./users.schema";

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function listUsers(
  actor: AuthenticatedUser,
  query: ListUsersQuery,
) {
  const where: Prisma.UserWhereInput = {
    pharmacyId: actor.pharmacyId,
    ...(query.role ? { role: query.role } : {}),
    ...(query.active !== undefined ? { isActive: query.active } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { email: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: { createdAt: "desc" },
      skip,
      take: query.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  return { items, total };
}

export async function createUser(
  actor: AuthenticatedUser,
  input: CreateUserInput,
) {
  assertNotDemoRestricted(actor);

  const policyError = validatePasswordPolicy(input.password);
  if (policyError) {
    throw new AppError(400, "VALIDATION_ERROR", policyError, [
      { field: "password", issue: policyError },
    ]);
  }

  const normalizedEmail = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(
      409,
      "DUPLICATE_EMAIL",
      "A user with this email already exists",
    );
  }

  const passwordHash = await hashPassword(input.password);
  const created = await prisma.user.create({
    data: {
      pharmacyId: actor.pharmacyId,
      name: input.name,
      email: normalizedEmail,
      passwordHash,
      role: input.role,
    },
    select: userSelect,
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "USER_CREATED",
    entityType: "user",
    entityId: created.id,
    metadata: { email: created.email, role: created.role },
  });

  return created;
}

export async function updateUser(
  actor: AuthenticatedUser,
  targetUserId: string,
  input: UpdateUserInput,
) {
  assertNotDemoRestricted(actor);

  const existing = await prisma.user.findFirst({
    where: { id: targetUserId, pharmacyId: actor.pharmacyId },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "User not found");
  }

  if (targetUserId === actor.id && input.isActive === false) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "You cannot deactivate your own account",
      [{ field: "isActive", issue: "Cannot deactivate self" }],
    );
  }

  if (targetUserId === actor.id && input.role && input.role !== actor.role) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "You cannot change your own role",
      [{ field: "role", issue: "Cannot change own role" }],
    );
  }

  const shouldBumpToken =
    (input.role !== undefined && input.role !== existing.role) ||
    (input.isActive !== undefined && input.isActive !== existing.isActive);

  const updated = await prisma.user.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(shouldBumpToken ? { tokenVersion: { increment: 1 } } : {}),
    },
    select: userSelect,
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "USER_UPDATED",
    entityType: "user",
    entityId: updated.id,
    metadata: {
      before: {
        name: existing.name,
        role: existing.role,
        isActive: existing.isActive,
      },
      after: {
        name: updated.name,
        role: updated.role,
        isActive: updated.isActive,
      },
    },
  });

  return updated;
}

export async function resetUserPassword(
  actor: AuthenticatedUser,
  targetUserId: string,
  input: ResetPasswordInput,
) {
  assertNotDemoRestricted(actor);

  const policyError = validatePasswordPolicy(input.newPassword);
  if (policyError) {
    throw new AppError(400, "VALIDATION_ERROR", policyError, [
      { field: "newPassword", issue: policyError },
    ]);
  }

  const existing = await prisma.user.findFirst({
    where: { id: targetUserId, pharmacyId: actor.pharmacyId },
    select: { id: true, email: true },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "User not found");
  }

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: existing.id },
    data: {
      passwordHash,
      tokenVersion: { increment: 1 },
      failedLoginCount: 0,
      lockedUntil: null,
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "USER_PASSWORD_RESET",
    entityType: "user",
    entityId: existing.id,
    metadata: { email: existing.email },
  });

  return { ok: true };
}
