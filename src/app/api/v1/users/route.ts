import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseQuery } from "@/server/middleware/validate";
import { created, paginated, withRouteHandler } from "@/server/http/response";
import {
  createUserSchema,
  listUsersQuerySchema,
} from "@/server/modules/users/users.schema";
import { createUser, listUsers } from "@/server/modules/users/users.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "user:manage");
      userId = actor.id;
      const query = parseQuery(req, listUsersQuerySchema);
      const { items, total } = await listUsers(actor, query);
      return paginated(items, {
        page: query.page,
        pageSize: query.pageSize,
        total,
      });
    },
    () => userId,
  );
}

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "user:manage");
      userId = actor.id;
      const body = await parseJsonBody(req, createUserSchema);
      const user = await createUser(actor, body);
      return created(user);
    },
    () => userId,
  );
}
