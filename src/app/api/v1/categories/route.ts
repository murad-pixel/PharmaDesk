import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { created, ok, withRouteHandler } from "@/server/http/response";
import { createCategorySchema } from "@/server/modules/medicines/medicines.schema";
import {
  createCategory,
  listCategories,
} from "@/server/modules/medicines/categories.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:read");
      userId = actor.id;
      const categories = await listCategories(actor);
      return ok(categories);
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
      const body = await parseJsonBody(req, createCategorySchema);
      const category = await createCategory(actor, body.name);
      return created(category);
    },
    () => userId,
  );
}
