import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseQuery } from "@/server/middleware/validate";
import { created, paginated, withRouteHandler } from "@/server/http/response";
import {
  createPurchaseSchema,
  listPurchasesQuerySchema,
} from "@/server/modules/purchases/purchases.schema";
import {
  createPurchase,
  listPurchases,
} from "@/server/modules/purchases/purchases.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "purchase:read");
      userId = actor.id;
      const query = parseQuery(req, listPurchasesQuerySchema);
      const { items, total } = await listPurchases(actor, query);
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
      const actor = await requireAuth(req, "purchase:write");
      userId = actor.id;
      const url = new URL(req.url);
      const allowExpired = url.searchParams.get("allowExpired") === "true";
      const body = await parseJsonBody(req, createPurchaseSchema);
      const purchase = await createPurchase(actor, body, { allowExpired });
      return created(purchase);
    },
    () => userId,
  );
}
