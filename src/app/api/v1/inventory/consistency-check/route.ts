import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getConsistencyCheck } from "@/server/modules/inventory/inventory.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "inventory:consistency");
      userId = actor.id;
      const result = await getConsistencyCheck(actor);
      return ok(result);
    },
    () => userId,
  );
}
