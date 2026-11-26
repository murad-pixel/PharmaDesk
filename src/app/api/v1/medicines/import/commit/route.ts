import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { commitImportSchema } from "@/server/modules/medicines/medicines.schema";
import { commitMedicinesImport } from "@/server/modules/medicines/import.service";

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:write");
      userId = actor.id;
      const body = await parseJsonBody(req, commitImportSchema);
      const result = await commitMedicinesImport(actor, body.importToken);
      return ok(result);
    },
    () => userId,
  );
}
