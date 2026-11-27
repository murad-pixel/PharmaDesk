import { requireAuth } from "@/server/middleware/auth";
import { ok, withRouteHandler } from "@/server/http/response";
import { getDashboardData } from "@/server/modules/reports/reports.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "dashboard:read");
      userId = actor.id;
      const data = await getDashboardData(actor);
      return ok(data);
    },
    () => userId,
  );
}
