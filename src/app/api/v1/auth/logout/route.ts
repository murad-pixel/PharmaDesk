import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { buildSessionCookieOptions } from "@/server/modules/auth/jwt";

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "auth:me");
      userId = actor.id;
      const res = ok({ ok: true });
      const cookieOpts = buildSessionCookieOptions();
      res.cookies.set(cookieOpts.name, "", {
        httpOnly: cookieOpts.httpOnly,
        sameSite: cookieOpts.sameSite,
        secure: cookieOpts.secure,
        path: cookieOpts.path,
        maxAge: 0,
      });
      return res;
    },
    () => userId,
  );
}
