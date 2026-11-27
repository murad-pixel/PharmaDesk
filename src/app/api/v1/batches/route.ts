import { requireAuth } from "@/server/middleware/auth";
import { parseQuery } from "@/server/middleware/validate";
import { paginated, withRouteHandler } from "@/server/http/response";
import { listBatchesQuerySchema } from "@/server/modules/inventory/inventory.schema";
import { listBatches } from "@/server/modules/inventory/inventory.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "inventory:read");
      userId = actor.id;
      const query = parseQuery(req, listBatchesQuerySchema);
      const { items, total } = await listBatches(actor, query);
      return paginated(items, {
        page: query.page,
        pageSize: query.pageSize,
        total,
      });
    },
    () => userId,
  );
}
