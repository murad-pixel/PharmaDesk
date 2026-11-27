import { requireAuth } from "@/server/middleware/auth";
import { parseQuery } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { csvResponse, toCsvString } from "@/server/lib/csv";
import { reportDateRangeQuerySchema } from "@/server/modules/reports/reports.schema";
import { getWastageReport } from "@/server/modules/reports/reports.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "report:read");
      userId = actor.id;
      const query = parseQuery(req, reportDateRangeQuerySchema);
      const data = await getWastageReport(actor, query);

      if (query.format === "csv") {
        const headers = [
          "date",
          "type",
          "medicineName",
          "batchNo",
          "quantityLost",
          "unitCost",
          "lossValue",
          "reason",
          "userName",
        ];
        const csv = toCsvString(headers, data.items);
        return csvResponse("wastage-report.csv", csv);
      }

      return ok(data);
    },
    () => userId,
  );
}
