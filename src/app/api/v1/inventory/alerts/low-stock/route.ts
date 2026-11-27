import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getLowStockList } from "@/server/modules/inventory/inventory.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "inventory:read");
      userId = actor.id;
      const list = await getLowStockList(actor);
      return ok(list);
    },
    () => userId,
  );
}
