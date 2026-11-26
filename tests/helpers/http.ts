import { SESSION_COOKIE_NAME } from "@/server/modules/auth/jwt";

export function makeJsonRequest(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
    origin?: string | null;
    host?: string;
    contentType?: string;
    ip?: string;
  } = {},
): Request {
  const method = options.method ?? "GET";
  const headers = new Headers();
  headers.set("host", options.host ?? "localhost:3000");
  if (options.ip) {
    headers.set("x-forwarded-for", options.ip);
  }

  if (options.origin !== null && method !== "GET") {
    headers.set("origin", options.origin ?? "http://localhost:3000");
  }

  if (options.token) {
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${options.token}`);
  }

  if (method !== "GET" && method !== "HEAD") {
    headers.set("content-type", options.contentType ?? "application/json");
  }

  return new Request(`http://localhost:3000${path}`, {
    method,
    headers,
    ...(options.body !== undefined
      ? {
          body:
            typeof options.body === "string"
              ? options.body
              : JSON.stringify(options.body),
        }
      : {}),
  });
}

export function extractSessionCookie(res: Response): string | null {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return null;
  const match = setCookie.match(
    new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`),
  );
  return match ? match[1] : null;
}
