import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseUuidParam } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { updateCategorySchema } from "@/server/modules/medicines/medicines.schema";
import { updateCategory } from "@/server/modules/medicines/categories.service";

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
      const categoryId = parseUuidParam(id, "id");
      const body = await parseJsonBody(req, updateCategorySchema);
      const updated = await updateCategory(actor, categoryId, body.name);
      return ok(updated);
    },
    () => userId,
  );
}
