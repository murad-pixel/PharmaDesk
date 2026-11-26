import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseUuidParam } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { resetPasswordSchema } from "@/server/modules/users/users.schema";
import { resetUserPassword } from "@/server/modules/users/users.service";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "user:manage");
      userId = actor.id;
      const { id } = await context.params;
      const targetId = parseUuidParam(id, "id");
      const body = await parseJsonBody(req, resetPasswordSchema);
      const result = await resetUserPassword(actor, targetId, body);
      return ok(result);
    },
    () => userId,
  );
}
