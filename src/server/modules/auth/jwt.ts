import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@prisma/client";
import { getEnv } from "@/lib/env";

export const SESSION_COOKIE_NAME = "pharmadesk_session";

export interface SessionJwtPayload {
  sub: string;
  pharmacyId: string;
  role: UserRole;
  tokenVersion: number;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().JWT_SECRET);
}

export async function signSessionToken(
  payload: SessionJwtPayload,
): Promise<string> {
  const env = getEnv();
  return new SignJWT({
    pharmacyId: payload.pharmacyId,
    role: payload.role,
    tokenVersion: payload.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${env.SESSION_HOURS}h`)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string,
): Promise<SessionJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.pharmacyId !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.tokenVersion !== "number"
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      pharmacyId: payload.pharmacyId,
      role: payload.role as UserRole,
      tokenVersion: payload.tokenVersion,
    };
  } catch {
    return null;
  }
}

export function buildSessionCookieOptions(): {
  name: string;
  httpOnly: boolean;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
} {
  const env = getEnv();
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: env.SESSION_HOURS * 60 * 60,
  };
}
