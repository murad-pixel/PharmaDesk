export interface RequestLogEntry {
  requestId: string;
  userId: string | null;
  method: string;
  route: string;
  status: number;
  durationMs: number;
}

export function logRequest(entry: RequestLogEntry): void {
  if (process.env.NODE_ENV === "test") {
    return;
  }
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: entry.status >= 500 ? "error" : "info",
      ...entry,
    }),
  );
}

/**
 * Truncates IP address for privacy-conscious audit logging per SECURITY_ARCHITECTURE.md §3.
 */
export function truncateIp(rawIp: string | null | undefined): string {
  if (!rawIp) return "unknown";
  const ip = rawIp.split(",")[0]?.trim() ?? "";
  if (!ip) return "unknown";
  if (ip.includes(".")) {
    const parts = ip.split(".");
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
    }
  }
  if (ip.includes(":")) {
    const groups = ip.split(":");
    return `${groups.slice(0, 3).join(":")}::`;
  }
  return "unknown";
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "127.0.0.1";
  }
  return req.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}
