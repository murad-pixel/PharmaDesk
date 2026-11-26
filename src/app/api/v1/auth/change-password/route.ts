import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { changePasswordSchema } from "@/server/modules/auth/auth.schema";
import { changeOwnPassword } from "@/server/modules/auth/auth.service";
import { buildSessionCookieOptions } from "@/server/modules/auth/jwt";

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "auth:change_password");
      userId = actor.id;
      const body = await parseJsonBody(req, changePasswordSchema);
      const nextToken = await changeOwnPassword(actor, body);
      const res = ok({ ok: true });
      const cookieOpts = buildSessionCookieOptions();
      res.cookies.set(cookieOpts.name, nextToken, {
        httpOnly: cookieOpts.httpOnly,
        sameSite: cookieOpts.sameSite,
        secure: cookieOpts.secure,
        path: cookieOpts.path,
        maxAge: cookieOpts.maxAge,
      });
      return res;
    },
    () => userId,
  );
}
