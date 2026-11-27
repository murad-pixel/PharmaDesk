import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { updateSupplierSchema } from "@/server/modules/suppliers/suppliers.schema";
import {
  getSupplierById,
  updateSupplier,
} from "@/server/modules/suppliers/suppliers.service";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "supplier:manage");
      userId = actor.id;
      const supplier = await getSupplierById(actor, id);
      return ok(supplier);
    },
    () => userId,
  );
}

export async function PATCH(req: Request, { params }: RouteParams) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const { id } = await params;
      const actor = await requireAuth(req, "supplier:manage");
      userId = actor.id;
      const body = await parseJsonBody(req, updateSupplierSchema);
      const supplier = await updateSupplier(actor, id, body);
      return ok(supplier);
    },
    () => userId,
  );
}
