import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { updatePurchasePaymentSchema } from "@/server/modules/purchases/purchases.schema";
import { updatePurchasePayment } from "@/server/modules/purchases/purchases.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "purchase:write");
      userId = actor.id;
      const body = await parseJsonBody(req, updatePurchasePaymentSchema);
      const updated = await updatePurchasePayment(actor, id, body);
      return ok(updated);
    },
    () => userId,
  );
}
