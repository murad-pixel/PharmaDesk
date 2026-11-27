import { requireAuth } from "@/server/middleware/auth";
import { parseQuery } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { csvResponse, toCsvString } from "@/server/lib/csv";
import { reportDateRangeQuerySchema } from "@/server/modules/reports/reports.schema";
import { getStockValuationReport } from "@/server/modules/reports/reports.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "report:read");
      userId = actor.id;
      const query = parseQuery(req, reportDateRangeQuerySchema);
      const data = await getStockValuationReport(actor);

      if (query.format === "csv") {
        const headers = [
          "medicineName",
          "genericName",
          "dosageForm",
          "batchNo",
          "expiryDate",
          "quantity",
          "purchasePrice",
          "salePrice",
          "costValuation",
          "saleValuation",
        ];
        const csv = toCsvString(headers, data.items);
        return csvResponse("stock-valuation.csv", csv);
      }

      return ok(data);
    },
    () => userId,
  );
}
