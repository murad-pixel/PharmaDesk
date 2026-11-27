import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody, parseQuery } from "@/server/middleware/validate";
import { created, paginated, withRouteHandler } from "@/server/http/response";
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
} from "@/server/modules/suppliers/suppliers.schema";
import {
  createSupplier,
  listSuppliers,
} from "@/server/modules/suppliers/suppliers.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "supplier:manage");
      userId = actor.id;
      const query = parseQuery(req, listSuppliersQuerySchema);
      const { items, total } = await listSuppliers(actor, query);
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
      const actor = await requireAuth(req, "supplier:manage");
      userId = actor.id;
      const body = await parseJsonBody(req, createSupplierSchema);
      const supplier = await createSupplier(actor, body);
      return created(supplier);
    },
    () => userId,
  );
}
