import { z } from "zod";
import { AppError } from "@/server/http/errors";

const uuidSchema = z.string().uuid();

export async function parseJsonBody<T extends z.ZodType>(
  req: Request,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new AppError(400, "VALIDATION_ERROR", "Malformed JSON request body");
  }
  return schema.parse(raw);
}

export function parseQuery<T extends z.ZodType>(
  req: Request,
  schema: T,
): z.infer<T> {
  const url = new URL(req.url);
  const raw: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    raw[key] = value;
  });
  return schema.parse(raw);
}

export function parseUuidParam(value: string, field = "id"): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(400, "VALIDATION_ERROR", `Invalid ${field}`, [
      { field, issue: "Must be a valid UUID" },
    ]);
  }
  return parsed.data;
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  sort: z.string().trim().max(40).optional(),
});
