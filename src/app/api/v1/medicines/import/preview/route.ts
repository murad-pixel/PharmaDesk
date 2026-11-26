import { requireAuth } from "@/server/middleware/auth";
import { AppError } from "@/server/http/errors";
import { ok, withRouteHandler } from "@/server/http/response";
import { previewMedicinesImport } from "@/server/modules/medicines/import.service";

export async function POST(req: Request) {
  let userId: string | null = null;
  return withRouteHandler(
    req,
    async () => {
      const actor = await requireAuth(req, "medicine:write", {
        allowMultipart: true,
      });
      userId = actor.id;

      const formData = await req.formData().catch(() => null);
      if (!formData) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Expected multipart/form-data upload",
        );
      }

      const fileEntry = formData.get("file");
      if (!fileEntry || typeof fileEntry === "string") {
        throw new AppError(400, "VALIDATION_ERROR", "Missing file field", [
          { field: "file", issue: "Please attach an .xlsx file" },
        ]);
      }

      const arrayBuffer = await fileEntry.arrayBuffer();
      const result = await previewMedicinesImport(actor, {
        name: fileEntry.name || "upload.xlsx",
        type: fileEntry.type || "",
        buffer: Buffer.from(arrayBuffer),
      });

      return ok(result);
    },
    () => userId,
  );
}
