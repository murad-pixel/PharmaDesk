import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseQuery } from "@/server/middleware/validate";
import { created, paginated, withRouteHandler } from "@/server/http/response";
import {
  createSaleSchema,
  listSalesQuerySchema,
} from "@/server/modules/sales/sales.schema";
import {
  createSale,
  listSales,
} from "@/server/modules/sales/sales.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "sale:read");
      userId = actor.id;
      const query = parseQuery(req, listSalesQuerySchema);
      const { items, total } = await listSales(actor, query);
      return paginated(items, {
        page: query.page,
        pageSize: query.pageSize,
        total,
      });
    },
    () => userId,
  );
}

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "sale:create");
      userId = actor.id;
      const body = await parseJsonBody(req, createSaleSchema);
      const sale = await createSale(actor, body);
      return created(sale);
    },
    () => userId,
  );
}
