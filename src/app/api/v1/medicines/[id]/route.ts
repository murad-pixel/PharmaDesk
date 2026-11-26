import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseUuidParam } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { updateMedicineSchema } from "@/server/modules/medicines/medicines.schema";
import {
  getMedicineDetail,
  updateMedicine,
} from "@/server/modules/medicines/medicines.service";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:read");
      userId = actor.id;
      const { id } = await context.params;
      const medicineId = parseUuidParam(id, "id");
      const detail = await getMedicineDetail(actor, medicineId);
      return ok(detail);
    },
    () => userId,
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:write");
      userId = actor.id;
      const { id } = await context.params;
      const medicineId = parseUuidParam(id, "id");
      const body = await parseJsonBody(req, updateMedicineSchema);
      const updated = await updateMedicine(actor, medicineId, body);
      return ok(updated);
    },
    () => userId,
  );
}
