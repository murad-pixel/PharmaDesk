import crypto from "node:crypto";
import ExcelJS from "exceljs";
import { DosageForm, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { withTransaction } from "@/server/db/tx";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;
const PREVIEW_TTL_SECONDS = 900;

const FORMULA_PREFIX_RE = /^[=+\-@]/;

const TEMPLATE_HEADERS = [
  "brandName",
  "genericName",
  "manufacturer",
  "category",
  "strength",
  "dosageForm",
  "barcode",
  "packSize",
  "reorderLevel",
  "isControlled",
] as const;

const importRowSchema = z.object({
  brandName: z.string().trim().min(1, "brandName is required").max(150),
  genericName: z.string().trim().min(1, "genericName is required").max(150),
  manufacturer: z.string().trim().max(150).nullable(),
  category: z.string().trim().max(100).nullable(),
  strength: z.string().trim().max(50).nullable(),
  dosageForm: z.nativeEnum(DosageForm),
  barcode: z.string().trim().max(64).nullable(),
  packSize: z.number().int().min(1).max(10000),
  reorderLevel: z.number().int().min(0).max(100000),
  isControlled: z.boolean(),
});

export type ValidImportRow = z.infer<typeof importRowSchema>;

export interface ImportRowError {
  row: number;
  field: string;
  issue: string;
}

export interface ImportPreviewResult {
  importToken: string;
  expiresInSeconds: number;
  summary: {
    rows: number;
    valid: number;
    duplicates: number;
    invalid: number;
  };
  errors: ImportRowError[];
}

function hasXlsxMagicBytes(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  );
}

function extractSafeCellText(
  cell: ExcelJS.Cell,
  field: string,
  rowNumber: number,
  errors: ImportRowError[],
): string | null {
  if (cell.type === ExcelJS.ValueType.Formula) {
    errors.push({
      row: rowNumber,
      field,
      issue: "Formula cells are not allowed",
    });
    return null;
  }

  const raw = cell.value;
  if (raw === null || raw === undefined) return "";

  let text = "";
  if (typeof raw === "string") {
    text = raw.trim();
  } else if (typeof raw === "number" || typeof raw === "boolean") {
    text = String(raw);
  } else if (typeof raw === "object" && "text" in raw) {
    text = String(raw.text ?? "").trim();
  } else if (typeof raw === "object" && "richText" in raw && Array.isArray(raw.richText)) {
    text = raw.richText
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim();
  } else {
    text = String(cell.text ?? "").trim();
  }

  if (text.length > 0 && FORMULA_PREFIX_RE.test(text)) {
    errors.push({
      row: rowNumber,
      field,
      issue: "Values starting with formula characters (=, +, -, @) are not allowed",
    });
    return null;
  }

  return text;
}

function buildCompositeKey(
  brandName: string,
  strength: string | null,
  dosageForm: DosageForm,
): string {
  return `${brandName.trim().toLowerCase()}||${(strength ?? "").trim().toLowerCase()}||${dosageForm}`;
}

export async function generateImportTemplateBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Medicines");
  ws.addRow([...TEMPLATE_HEADERS]);
  ws.addRow([
    "Napa",
    "Paracetamol",
    "Beximco Pharmaceuticals",
    "Analgesic",
    "500 mg",
    "TABLET",
    "8901234567890",
    10,
    50,
    "false",
  ]);
  ws.getRow(1).font = { bold: true };
  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export async function previewMedicinesImport(
  actor: AuthenticatedUser,
  file: { name: string; type: string; buffer: Buffer },
): Promise<ImportPreviewResult> {
  if (file.buffer.length > MAX_IMPORT_BYTES) {
    throw new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      "Import file exceeds the 2 MB limit",
    );
  }

  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith(".xlsx") || !hasXlsxMagicBytes(file.buffer)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Only valid .xlsx files are supported",
      [{ field: "file", issue: "Expected a valid .xlsx spreadsheet" }],
    );
  }

  const workbook = new ExcelJS.Workbook();
  try {
    // exceljs expects ArrayBuffer; cast Buffer slice cleanly
    await workbook.xlsx.load(file.buffer.buffer.slice(
      file.buffer.byteOffset,
      file.buffer.byteOffset + file.buffer.byteLength,
    ) as ArrayBuffer);
  } catch {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Unable to parse .xlsx file",
      [{ field: "file", issue: "Corrupted or unsupported .xlsx archive" }],
    );
  }

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new AppError(400, "VALIDATION_ERROR", "Workbook has no worksheets");
  }

  const headerRow = sheet.getRow(1);
  const headerMap = new Map<string, number>();
  headerRow.eachCell((cell, colNumber) => {
    const val = String(cell.text ?? "").trim();
    if (val) headerMap.set(val, colNumber);
  });

  for (const requiredCol of ["brandName", "genericName", "dosageForm"]) {
    if (!headerMap.has(requiredCol)) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        `Missing required column "${requiredCol}" in header row`,
        [{ field: requiredCol, issue: "Missing column header" }],
      );
    }
  }

  const existingMedicines = await prisma.medicine.findMany({
    where: { pharmacyId: actor.pharmacyId },
    select: { brandName: true, strength: true, dosageForm: true, barcode: true },
  });

  const existingComposites = new Set(
    existingMedicines.map((m) =>
      buildCompositeKey(m.brandName, m.strength, m.dosageForm),
    ),
  );
  const existingBarcodes = new Set(
    existingMedicines
      .map((m) => m.barcode)
      .filter((b): b is string => Boolean(b)),
  );

  const seenComposites = new Set<string>();
  const seenBarcodes = new Set<string>();

  const validRows: ValidImportRow[] = [];
  const errors: ImportRowError[] = [];
  let totalRows = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (!row.hasValues) continue;

    totalRows += 1;
    if (totalRows > MAX_IMPORT_ROWS) {
      throw new AppError(
        413,
        "PAYLOAD_TOO_LARGE",
        `Spreadsheet exceeds maximum of ${MAX_IMPORT_ROWS} rows`,
      );
    }

    const rowErrors: ImportRowError[] = [];
    const getText = (colName: string): string | null => {
      const colIdx = headerMap.get(colName);
      if (!colIdx) return "";
      return extractSafeCellText(row.getCell(colIdx), colName, r, rowErrors);
    };

    const brandName = getText("brandName");
    const genericName = getText("genericName");
    const manufacturer = getText("manufacturer");
    const category = getText("category");
    const strength = getText("strength");
    const dosageFormRaw = getText("dosageForm");
    const barcode = getText("barcode");
    const packSizeRaw = getText("packSize");
    const reorderLevelRaw = getText("reorderLevel");
    const isControlledRaw = getText("isControlled");

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
      invalidCount += 1;
      continue;
    }

    const normalizedForm = (dosageFormRaw ?? "").trim().toUpperCase();
    if (!Object.values(DosageForm).includes(normalizedForm as DosageForm)) {
      errors.push({
        row: r,
        field: "dosageForm",
        issue: `Unknown value '${dosageFormRaw ?? ""}'`,
      });
      invalidCount += 1;
      continue;
    }

    const parsedPack =
      packSizeRaw && packSizeRaw.length > 0 ? Number(packSizeRaw) : 1;
    const parsedReorder =
      reorderLevelRaw && reorderLevelRaw.length > 0
        ? Number(reorderLevelRaw)
        : 10;
    const parsedControlled =
      (isControlledRaw ?? "").trim().toLowerCase() === "true";

    const candidate = importRowSchema.safeParse({
      brandName: brandName ?? "",
      genericName: genericName ?? "",
      manufacturer: manufacturer && manufacturer.length > 0 ? manufacturer : null,
      category: category && category.length > 0 ? category : null,
      strength: strength && strength.length > 0 ? strength : null,
      dosageForm: normalizedForm as DosageForm,
      barcode: barcode && barcode.length > 0 ? barcode : null,
      packSize: parsedPack,
      reorderLevel: parsedReorder,
      isControlled: parsedControlled,
    });

    if (!candidate.success) {
      for (const issue of candidate.error.issues) {
        errors.push({
          row: r,
          field: issue.path.join(".") || "row",
          issue: issue.message,
        });
      }
      invalidCount += 1;
      continue;
    }

    const rowData = candidate.data;
    const compKey = buildCompositeKey(
      rowData.brandName,
      rowData.strength,
      rowData.dosageForm,
    );

    const isDupComposite =
      existingComposites.has(compKey) || seenComposites.has(compKey);
    const isDupBarcode =
      rowData.barcode !== null &&
      (existingBarcodes.has(rowData.barcode) || seenBarcodes.has(rowData.barcode));

    if (isDupComposite || isDupBarcode) {
      duplicateCount += 1;
      continue;
    }

    seenComposites.add(compKey);
    if (rowData.barcode) seenBarcodes.add(rowData.barcode);
    validRows.push(rowData);
  }

  const token = `imp_${crypto.randomBytes(24).toString("hex")}`;
  const expiresAt = new Date(Date.now() + PREVIEW_TTL_SECONDS * 1000);

  await prisma.importPreview.create({
    data: {
      pharmacyId: actor.pharmacyId,
      userId: actor.id,
      token,
      payload: validRows as unknown as Prisma.InputJsonValue,
      expiresAt,
    },
  });

  return {
    importToken: token,
    expiresInSeconds: PREVIEW_TTL_SECONDS,
    summary: {
      rows: totalRows,
      valid: validRows.length,
      duplicates: duplicateCount,
      invalid: invalidCount,
    },
    errors: errors.slice(0, 200),
  };
}

export async function commitMedicinesImport(
  actor: AuthenticatedUser,
  importToken: string,
) {
  return withTransaction(async (tx) => {
    const preview = await tx.importPreview.findFirst({
      where: {
        token: importToken,
        pharmacyId: actor.pharmacyId,
        userId: actor.id,
      },
    });

    if (!preview) {
      throw new AppError(404, "NOT_FOUND", "Import preview token not found");
    }
    if (preview.consumedAt) {
      throw new AppError(409, "CONFLICT", "Import token has already been used");
    }
    if (preview.expiresAt <= new Date()) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Import preview has expired; please upload the file again",
      );
    }

    const rows = z.array(importRowSchema).parse(preview.payload);

    // Ensure categories exist
    const categoryNames = Array.from(
      new Set(rows.map((r) => r.category).filter((c): c is string => Boolean(c))),
    );
    const categoryIdByName = new Map<string, string>();
    for (const name of categoryNames) {
      const cat = await tx.category.upsert({
        where: { pharmacyId_name: { pharmacyId: actor.pharmacyId, name } },
        update: {},
        create: { pharmacyId: actor.pharmacyId, name },
        select: { id: true, name: true },
      });
      categoryIdByName.set(cat.name.toLowerCase(), cat.id);
    }

    // Re-check current medicines so concurrent changes never overwrite
    const currentMeds = await tx.medicine.findMany({
      where: { pharmacyId: actor.pharmacyId },
      select: { brandName: true, strength: true, dosageForm: true, barcode: true },
    });
    const existingComposites = new Set(
      currentMeds.map((m) =>
        buildCompositeKey(m.brandName, m.strength, m.dosageForm),
      ),
    );
    const existingBarcodes = new Set(
      currentMeds.map((m) => m.barcode).filter((b): b is string => Boolean(b)),
    );

    let inserted = 0;
    let skippedDuplicates = 0;

    const toCreate: Prisma.MedicineCreateManyInput[] = [];
    for (const row of rows) {
      const compKey = buildCompositeKey(
        row.brandName,
        row.strength,
        row.dosageForm,
      );
      if (
        existingComposites.has(compKey) ||
        (row.barcode !== null && existingBarcodes.has(row.barcode))
      ) {
        skippedDuplicates += 1;
        continue;
      }
      existingComposites.add(compKey);
      if (row.barcode) existingBarcodes.add(row.barcode);

      toCreate.push({
        pharmacyId: actor.pharmacyId,
        categoryId: row.category
          ? (categoryIdByName.get(row.category.toLowerCase()) ?? null)
          : null,
        brandName: row.brandName,
        genericName: row.genericName,
        manufacturer: row.manufacturer,
        strength: row.strength,
        dosageForm: row.dosageForm,
        barcode: row.barcode,
        packSize: row.packSize,
        reorderLevel: row.reorderLevel,
        isControlled: row.isControlled,
      });
    }

    if (toCreate.length > 0) {
      const result = await tx.medicine.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      inserted = result.count;
    }

    await tx.importPreview.update({
      where: { id: preview.id },
      data: { consumedAt: new Date() },
    });

    await recordAuditLog(tx, {
      pharmacyId: actor.pharmacyId,
      userId: actor.id,
      action: "MEDICINE_IMPORT_COMMITTED",
      entityType: "import_preview",
      entityId: preview.id,
      metadata: { inserted, skippedDuplicates },
    });

    return { inserted, skippedDuplicates };
  });
}
