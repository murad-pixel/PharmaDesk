import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseUuidParam } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { updateUserSchema } from "@/server/modules/users/users.schema";
import { updateUser } from "@/server/modules/users/users.service";

export async function PATCH(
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
      const body = await parseJsonBody(req, updateUserSchema);
      const updated = await updateUser(actor, targetId, body);
      return ok(updated);
    },
    () => userId,
  );
}
