import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./errors";
import { logRequest } from "@/server/lib/logger";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function created<T>(data: T): NextResponse {
  return NextResponse.json({ data }, { status: 201 });
}

export function paginated<T>(data: T[], meta: PaginationMeta): NextResponse {
  return NextResponse.json({ data, meta }, { status: 200 });
}

export function errorResponse(err: unknown): {
  response: NextResponse;
  status: number;
} {
  if (err instanceof AppError) {
    return {
      status: err.status,
      response: NextResponse.json(
        {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details ? { details: err.details } : {}),
          },
        },
        { status: err.status },
      ),
    };
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      issue: issue.message,
    }));
    return {
      status: 400,
      response: NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid request data",
            details,
          },
        },
        { status: 400 },
      ),
    };
  }

  console.error("Unhandled route error:", err);
  return {
    status: 500,
    response: NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
        },
      },
      { status: 500 },
    ),
  };
}

export async function withRouteHandler(
  req: Request,
  handler: (requestId: string) => Promise<NextResponse>,
  getUserId?: () => string | null,
): Promise<NextResponse> {
  const started = Date.now();
  const requestId = crypto.randomUUID();
  const url = new URL(req.url);
  try {
    const res = await handler(requestId);
    logRequest({
      requestId,
      userId: getUserId ? getUserId() : null,
      method: req.method,
      route: url.pathname,
      status: res.status,
      durationMs: Date.now() - started,
    });
    return res;
  } catch (err) {
    const { response, status } = errorResponse(err);
    logRequest({
      requestId,
      userId: getUserId ? getUserId() : null,
      method: req.method,
      route: url.pathname,
      status,
      durationMs: Date.now() - started,
    });
    return response;
  }
}
