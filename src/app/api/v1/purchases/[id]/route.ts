import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getPurchaseById } from "@/server/modules/purchases/purchases.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "purchase:read");
      userId = actor.id;
      const purchase = await getPurchaseById(actor, id);
      return ok(purchase);
    },
    () => userId,
  );
}
