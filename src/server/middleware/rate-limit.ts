import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";

export async function checkRateLimit(options: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<void> {
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO rate_limits ("key", "window_start", "count")
    VALUES (${options.key}, NOW(), 1)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN rate_limits.window_start + (${options.windowMs}::bigint * interval '1 millisecond') <= NOW() THEN 1
        ELSE rate_limits.count + 1
      END,
      "window_start" = CASE
        WHEN rate_limits.window_start + (${options.windowMs}::bigint * interval '1 millisecond') <= NOW() THEN NOW()
        ELSE rate_limits.window_start
      END
    RETURNING "count"
  `;

  const currentCount = rows[0]?.count ?? 1;
  if (currentCount > options.limit) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      "Too many requests. Please try again later.",
    );
  }
}
