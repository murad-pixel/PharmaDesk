import type { UserRole } from "@prisma/client";
import { AppError } from "@/server/http/errors";

export type Permission =
  | "auth:me"
  | "auth:change_password"
  | "dashboard:read"
  | "medicine:read"
  | "medicine:write"
  | "inventory:read"
  | "stock:adjust"
  | "inventory:consistency"
  | "purchase:read"
  | "purchase:write"
  | "supplier:manage"
  | "sale:create"
  | "sale:read"
  | "sale:void"
  | "report:read"
  | "settings:read"
  | "settings:write"
  | "user:manage"
  | "audit:read";

export const ROLE_PERMISSIONS: Record<Permission, readonly UserRole[]> = {
  "auth:me": ["CASHIER", "MANAGER", "ADMIN"],
  "auth:change_password": ["CASHIER", "MANAGER", "ADMIN"],
  "dashboard:read": ["CASHIER", "MANAGER", "ADMIN"],
  "medicine:read": ["CASHIER", "MANAGER", "ADMIN"],
  "medicine:write": ["MANAGER", "ADMIN"],
  "inventory:read": ["CASHIER", "MANAGER", "ADMIN"],
  "stock:adjust": ["MANAGER", "ADMIN"],
  "inventory:consistency": ["ADMIN"],
  "purchase:read": ["MANAGER", "ADMIN"],
  "purchase:write": ["MANAGER", "ADMIN"],
  "supplier:manage": ["MANAGER", "ADMIN"],
  "sale:create": ["CASHIER", "MANAGER", "ADMIN"],
  "sale:read": ["CASHIER", "MANAGER", "ADMIN"],
  "sale:void": ["MANAGER", "ADMIN"],
  "report:read": ["MANAGER", "ADMIN"],
  "settings:read": ["CASHIER", "MANAGER", "ADMIN"],
  "settings:write": ["ADMIN"],
  "user:manage": ["ADMIN"],
  "audit:read": ["ADMIN"],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const allowed = ROLE_PERMISSIONS[permission];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function requirePermission(
  role: UserRole,
  permission: Permission,
): void {
  if (!hasPermission(role, permission)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to perform this action",
    );
  }
}
