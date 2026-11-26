import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "auth:me");
      userId = actor.id;
      return ok({
        id: actor.id,
        name: actor.name,
        email: actor.email,
        role: actor.role,
        pharmacyId: actor.pharmacyId,
        isDemo: actor.isDemo,
      });
    },
    () => userId,
  );
}
