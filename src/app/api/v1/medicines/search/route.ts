import { requireAuth } from "@/server/middleware/auth";
import { parseQuery } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { searchMedicinesQuerySchema } from "@/server/modules/medicines/medicines.schema";
import { searchMedicinesPos } from "@/server/modules/medicines/medicines.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:read");
      userId = actor.id;
      const query = parseQuery(req, searchMedicinesQuerySchema);
      const results = await searchMedicinesPos(actor, query);
      return ok(results);
    },
    () => userId,
  );
}
