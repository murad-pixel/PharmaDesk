import { cookies } from "next/headers";
import type { UserRole } from "@prisma/client";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import { assertJsonContentType, assertSameOrigin } from "./csrf";
import { checkRateLimit } from "./rate-limit";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/server/modules/auth/jwt";
import {
  requirePermission,
  type Permission,
} from "@/server/modules/auth/permissions";

export const DEMO_USER_EMAILS = new Set([
  "admin@demo.com",
  "manager@demo.com",
  "cashier@demo.com",
]);

export interface AuthenticatedUser {
  id: string;
  pharmacyId: string;
  name: string;
  email: string;
  role: UserRole;
  isDemo: boolean;
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

async function resolveUserFromToken(
  token: string | null,
): Promise<AuthenticatedUser | null> {
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      pharmacyId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      tokenVersion: true,
    },
  });

  if (
    !user ||
    !user.isActive ||
    user.pharmacyId !== payload.pharmacyId ||
    user.tokenVersion !== payload.tokenVersion
  ) {
    return null;
  }

  return {
    id: user.id,
    pharmacyId: user.pharmacyId,
    name: user.name,
    email: user.email,
    role: user.role,
    isDemo: DEMO_USER_EMAILS.has(user.email.toLowerCase()),
  };
}

export async function getServerSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  return resolveUserFromToken(token);
}

export async function requireAuth(
  req: Request,
  permission: Permission,
  options?: { skipRateLimit?: boolean; allowMultipart?: boolean },
): Promise<AuthenticatedUser> {
  assertSameOrigin(req);
  if (!options?.allowMultipart) {
    assertJsonContentType(req);
  }

  const token = parseCookieValue(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  const user = await resolveUserFromToken(token);
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }

  if (!options?.skipRateLimit) {
    await checkRateLimit({
      key: `api:${user.id}`,
      limit: 120,
      windowMs: 60_000,
    });
  }

  requirePermission(user.role, permission);
  return user;
}

export function assertNotDemoRestricted(user: AuthenticatedUser): void {
  if (getEnv().DEMO_MODE && user.isDemo) {
    throw new AppError(
      403,
      "DEMO_ACCOUNT_RESTRICTED",
      "Demo accounts cannot change passwords or manage users when DEMO_MODE is enabled",
    );
  }
}
