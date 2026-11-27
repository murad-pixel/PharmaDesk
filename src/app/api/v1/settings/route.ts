import { requireAuth } from "@/server/middleware/auth";
import { parseJsonBody } from "@/server/middleware/validate";
import { ok, withRouteHandler } from "@/server/http/response";
import { updateSettingsSchema } from "@/server/modules/settings/settings.schema";
import { getSettings, updateSettings } from "@/server/modules/settings/settings.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "settings:read");
      userId = actor.id;
      const settings = await getSettings(actor);
      return ok(settings);
    },
    () => userId,
  );
}

export async function PATCH(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "settings:write");
      userId = actor.id;
      const body = await parseJsonBody(req, updateSettingsSchema);
      const updated = await updateSettings(actor, body);
      return ok(updated);
    },
    () => userId,
  );
}
