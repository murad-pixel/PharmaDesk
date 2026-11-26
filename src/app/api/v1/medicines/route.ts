import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseQuery } from "@/server/middleware/validate";
import { created, paginated, withRouteHandler } from "@/server/http/response";
import {
  createMedicineSchema,
  listMedicinesQuerySchema,
} from "@/server/modules/medicines/medicines.schema";
import {
  createMedicine,
  listMedicines,
} from "@/server/modules/medicines/medicines.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:read");
      userId = actor.id;
      const query = parseQuery(req, listMedicinesQuerySchema);
      const { items, total } = await listMedicines(actor, query);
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
      const actor = await requireAuth(req, "medicine:write");
      userId = actor.id;
      const body = await parseJsonBody(req, createMedicineSchema);
      const medicine = await createMedicine(actor, body);
      return created(medicine);
    },
    () => userId,
  );
}
