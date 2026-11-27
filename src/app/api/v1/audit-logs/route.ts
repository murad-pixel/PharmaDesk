import { requireAuth } from "@/server/middleware/auth";
import { parseQuery } from "@/server/middleware/validate";
import { paginated, withRouteHandler } from "@/server/http/response";
import { prisma } from "@/server/db/prisma";
import { listAuditLogsQuerySchema } from "@/server/modules/audit/audit.schema";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "audit:read");
      userId = actor.id;
      const query = parseQuery(req, listAuditLogsQuerySchema);

      const where = {
        pharmacyId: actor.pharmacyId,
        ...(query.userId ? { userId: query.userId } : {}),
        ...(query.action ? { action: { contains: query.action, mode: "insensitive" as const } } : {}),
        ...(query.from || query.to
          ? {
              createdAt: {
                ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
                ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
      };

      const [items, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
          orderBy: { createdAt: "desc" },
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        prisma.auditLog.count({ where }),
      ]);

      return paginated(items, {
        page: query.page,
        pageSize: query.pageSize,
        total,
      });
    },
    () => userId,
  );
}
