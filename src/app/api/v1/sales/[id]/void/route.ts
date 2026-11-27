import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { voidSaleSchema } from "@/server/modules/sales/sales.schema";
import { voidSale } from "@/server/modules/sales/sales.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "sale:void");
      userId = actor.id;
      const body = await parseJsonBody(req, voidSaleSchema);
      const voided = await voidSale(actor, id, body);
      return ok(voided);
    },
    () => userId,
  );
}
