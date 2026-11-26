import { assertJsonContentType, assertSameOrigin } from "@/server/middleware/csrf";
import { parseJsonBody } from "@/server/middleware/validate";
import { getClientIp } from "@/server/lib/logger";
import { ok, withRouteHandler } from "@/server/http/response";
import { buildSessionCookieOptions } from "@/server/modules/auth/jwt";
import { loginSchema } from "@/server/modules/auth/auth.schema";
import { loginWithEmail } from "@/server/modules/auth/auth.service";

export async function POST(req: Request) {
  let loggedUserId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      assertSameOrigin(req);
      assertJsonContentType(req);
      const body = await parseJsonBody(req, loginSchema);
      const result = await loginWithEmail(body, getClientIp(req));
      loggedUserId = result.user.id;

      const res = ok({
        id: result.user.id,
        name: result.user.name,
        role: result.user.role,
      });
      const cookieOpts = buildSessionCookieOptions();
      res.cookies.set(cookieOpts.name, result.token, {
        httpOnly: cookieOpts.httpOnly,
        sameSite: cookieOpts.sameSite,
        secure: cookieOpts.secure,
        path: cookieOpts.path,
        maxAge: cookieOpts.maxAge,
      });
      return res;
    },
    () => loggedUserId,
  );
}
