import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getBatchMovements } from "@/server/modules/inventory/inventory.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "stock:adjust");
      userId = actor.id;
      const data = await getBatchMovements(actor, id);
      return ok(data);
    },
    () => userId,
  );
}
