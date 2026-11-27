import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getAlertSummary } from "@/server/modules/inventory/inventory.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "inventory:read");
      userId = actor.id;
      const summary = await getAlertSummary(actor);
      return ok(summary);
    },
    () => userId,
  );
}
