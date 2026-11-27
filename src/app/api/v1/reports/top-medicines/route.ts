import { requireAuth } from "@/server/middleware/auth";
import { parseQuery } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { csvResponse, toCsvString } from "@/server/lib/csv";
import { topMedicinesQuerySchema } from "@/server/modules/reports/reports.schema";
import { getTopMedicinesReport } from "@/server/modules/reports/reports.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "report:read");
      userId = actor.id;
      const query = parseQuery(req, topMedicinesQuerySchema);
      const data = await getTopMedicinesReport(actor, query);

      if (query.format === "csv") {
        const headers = ["brandName", "genericName", "dosageForm", "quantitySold", "revenue"];
        const csv = toCsvString(headers, data.items);
        return csvResponse("top-medicines.csv", csv);
      }

      return ok(data);
    },
    () => userId,
  );
}
