import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { adjustStockSchema } from "@/server/modules/inventory/inventory.schema";
import { adjustBatch } from "@/server/modules/inventory/inventory.service";

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "stock:adjust");
      userId = actor.id;
      const body = await parseJsonBody(req, adjustStockSchema);
      const result = await adjustBatch(actor, body);
      return ok(result);
    },
    () => userId,
  );
}
