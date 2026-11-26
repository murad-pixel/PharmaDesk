import { getEnv } from "@/lib/env";
import { AppError } from "@/server/http/errors";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function assertSameOrigin(req: Request): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return;
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    throw new AppError(
      403,
      "CSRF_ORIGIN_MISMATCH",
      "Missing Origin header on mutating request",
    );
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError(
      403,
      "CSRF_ORIGIN_MISMATCH",
      "Invalid Origin header",
    );
  }

  const envHost = new URL(getEnv().APP_URL).host;
  const reqHost = req.headers.get("host");

  const allowed = originHost === envHost || (reqHost !== null && originHost === reqHost);
  if (!allowed) {
    throw new AppError(
      403,
      "CSRF_ORIGIN_MISMATCH",
      "Cross-origin mutating requests are not allowed",
    );
  }
}

export function assertJsonContentType(req: Request): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    return;
  }
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new AppError(
      400,
      "UNSUPPORTED_CONTENT_TYPE",
      "Content-Type must be application/json",
    );
  }
}
