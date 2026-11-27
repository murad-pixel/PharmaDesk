import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getSaleById } from "@/server/modules/sales/sales.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "sale:read");
      userId = actor.id;
      const sale = await getSaleById(actor, id);
      return ok(sale);
    },
    () => userId,
  );
}
