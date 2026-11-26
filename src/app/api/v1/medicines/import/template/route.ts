import { NextResponse } from "next/server";
import { requireAuth } from "@/server/middleware/auth";
import { withRouteHandler } from "@/server/http/response";
import { generateImportTemplateBuffer } from "@/server/modules/medicines/import.service";

export async function GET(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:write");
      userId = actor.id;
      const buffer = await generateImportTemplateBuffer();
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition":
            'attachment; filename="pharmadesk-medicines-template.xlsx"',
          "Cache-Control": "no-store",
        },
      });
    },
    () => userId,
  );
}
