import { Prisma, type DosageForm } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import type {
  CreateMedicineInput,
  ListMedicinesQuery,
  SearchMedicinesQuery,
  UpdateMedicineInput,
} from "./medicines.schema";

interface MedicineListRowRaw {
  id: string;
  brand_name: string;
  generic_name: string;
  manufacturer: string | null;
  strength: string | null;
  dosage_form: DosageForm;
  barcode: string | null;
  pack_size: number;
  reorder_level: number;
  is_controlled: boolean;
  is_active: boolean;
  category_id: string | null;
  category_name: string | null;
  sellable_stock: bigint | number;
  next_expiry: Date | null;
  unit_price: Prisma.Decimal | string | null;
}

interface MedicineSearchRowRaw {
  id: string;
  brand_name: string;
  generic_name: string;
  strength: string | null;
  dosage_form: DosageForm;
  barcode: string | null;
  pack_size: number;
  sellable_stock: bigint | number;
  next_expiry: Date | null;
  unit_price: Prisma.Decimal | string | null;
}

function formatDateOnly(d: Date | null): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

function formatDecimalString(
  val: Prisma.Decimal | string | null | undefined,
): string | null {
  if (val === null || val === undefined) return null;
  return Number(val).toFixed(2);
}

function normalizeOptional(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function assertValidCategory(
  pharmacyId: string,
  categoryId: string | null | undefined,
): Promise<void> {
  if (!categoryId) return;
  const cat = await prisma.category.findFirst({
    where: { id: categoryId, pharmacyId },
    select: { id: true },
  });
  if (!cat) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid categoryId", [
      { field: "categoryId", issue: "Category does not exist" },
    ]);
  }
}

export async function listMedicines(
  actor: AuthenticatedUser,
  query: ListMedicinesQuery,
) {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`m.pharmacy_id = ${actor.pharmacyId}::uuid`,
  ];

  if (query.active !== "all") {
    const isActive = query.active === "true";
    conditions.push(Prisma.sql`m.is_active = ${isActive}`);
  }
  if (query.categoryId) {
    conditions.push(Prisma.sql`m.category_id = ${query.categoryId}::uuid`);
  }
  if (query.dosageForm) {
    conditions.push(
      Prisma.sql`m.dosage_form = ${query.dosageForm}::"DosageForm"`,
    );
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(
      Prisma.sql`(m.brand_name ILIKE ${pattern} OR m.generic_name ILIKE ${pattern} OR m.barcode = ${query.q})`,
    );
  }

  const whereClause = Prisma.join(conditions, " AND ");
  const havingClause = query.lowStock
    ? Prisma.sql`HAVING COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0) <= m.reorder_level`
    : Prisma.empty;

  const offset = (query.page - 1) * query.pageSize;

  const rows = await prisma.$queryRaw<MedicineListRowRaw[]>`
    SELECT
      m.id,
      m.brand_name,
      m.generic_name,
      m.manufacturer,
      m.strength,
      m.dosage_form,
      m.barcode,
      m.pack_size,
      m.reorder_level,
      m.is_controlled,
      m.is_active,
      m.category_id,
      c.name AS category_name,
      COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0)::bigint AS sellable_stock,
      MIN(b.expiry_date) FILTER (WHERE b.quantity > 0 AND b.expiry_date >= CURRENT_DATE) AS next_expiry,
      (
        SELECT b2.sale_price
        FROM batches b2
        WHERE b2.medicine_id = m.id
          AND b2.quantity > 0
          AND b2.expiry_date >= CURRENT_DATE
        ORDER BY b2.expiry_date ASC, b2.created_at ASC
        LIMIT 1
      ) AS unit_price
    FROM medicines m
    LEFT JOIN categories c ON c.id = m.category_id
    LEFT JOIN batches b ON b.medicine_id = m.id
    WHERE ${whereClause}
    GROUP BY m.id, c.name
    ${havingClause}
    ORDER BY m.brand_name ASC, m.strength ASC
    LIMIT ${query.pageSize} OFFSET ${offset}
  `;

  const countRows = await prisma.$queryRaw<Array<{ total: bigint }>>`
    SELECT COUNT(*)::bigint AS total
    FROM (
      SELECT m.id
      FROM medicines m
      LEFT JOIN batches b ON b.medicine_id = m.id
      WHERE ${whereClause}
      GROUP BY m.id
      ${havingClause}
    ) sub
  `;

  const total = Number(countRows[0]?.total ?? 0);

  const items = rows.map((r) => ({
    id: r.id,
    brandName: r.brand_name,
    genericName: r.generic_name,
    manufacturer: r.manufacturer,
    strength: r.strength,
    dosageForm: r.dosage_form,
    barcode: r.barcode,
    packSize: r.pack_size,
    reorderLevel: r.reorder_level,
    isControlled: r.is_controlled,
    isActive: r.is_active,
    categoryId: r.category_id,
    categoryName: r.category_name,
    sellableStock: Number(r.sellable_stock),
    nextExpiry: formatDateOnly(r.next_expiry),
    unitPrice: formatDecimalString(r.unit_price),
  }));

  return { items, total };
}

export async function searchMedicinesPos(
  actor: AuthenticatedUser,
  query: SearchMedicinesQuery,
) {
  const barcode = normalizeOptional(query.barcode);
  const q = normalizeOptional(query.q);

  if (!barcode && !q) {
    return [];
  }

  let rows: MedicineSearchRowRaw[];

  if (barcode) {
    rows = await prisma.$queryRaw<MedicineSearchRowRaw[]>`
      SELECT
        m.id,
        m.brand_name,
        m.generic_name,
        m.strength,
        m.dosage_form,
        m.barcode,
        m.pack_size,
        COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0)::bigint AS sellable_stock,
        MIN(b.expiry_date) FILTER (WHERE b.quantity > 0 AND b.expiry_date >= CURRENT_DATE) AS next_expiry,
        (
          SELECT b2.sale_price
          FROM batches b2
          WHERE b2.medicine_id = m.id
            AND b2.quantity > 0
            AND b2.expiry_date >= CURRENT_DATE
          ORDER BY b2.expiry_date ASC, b2.created_at ASC
          LIMIT 1
        ) AS unit_price
      FROM medicines m
      LEFT JOIN batches b ON b.medicine_id = m.id
      WHERE m.pharmacy_id = ${actor.pharmacyId}::uuid
        AND m.is_active = true
        AND m.barcode = ${barcode}
      GROUP BY m.id
      LIMIT 20
    `;
  } else {
    const searchTerm = q!;
    const prefix = `${searchTerm}%`;
    const contains = `%${searchTerm}%`;

    rows = await prisma.$queryRaw<MedicineSearchRowRaw[]>`
      SELECT
        m.id,
        m.brand_name,
        m.generic_name,
        m.strength,
        m.dosage_form,
        m.barcode,
        m.pack_size,
        COALESCE(SUM(b.quantity) FILTER (WHERE b.expiry_date >= CURRENT_DATE), 0)::bigint AS sellable_stock,
        MIN(b.expiry_date) FILTER (WHERE b.quantity > 0 AND b.expiry_date >= CURRENT_DATE) AS next_expiry,
        (
          SELECT b2.sale_price
          FROM batches b2
          WHERE b2.medicine_id = m.id
            AND b2.quantity > 0
            AND b2.expiry_date >= CURRENT_DATE
          ORDER BY b2.expiry_date ASC, b2.created_at ASC
          LIMIT 1
        ) AS unit_price
      FROM medicines m
      LEFT JOIN batches b ON b.medicine_id = m.id
      WHERE m.pharmacy_id = ${actor.pharmacyId}::uuid
        AND m.is_active = true
        AND (
          m.barcode = ${searchTerm}
          OR m.brand_name ILIKE ${contains}
          OR m.generic_name ILIKE ${contains}
          OR similarity(m.brand_name, ${searchTerm}) > 0.25
          OR similarity(m.generic_name, ${searchTerm}) > 0.25
        )
      GROUP BY m.id
      ORDER BY
        CASE WHEN m.barcode = ${searchTerm} THEN 0
             WHEN m.brand_name ILIKE ${prefix} THEN 1
             WHEN m.generic_name ILIKE ${prefix} THEN 2
             ELSE 3 END,
        GREATEST(similarity(m.brand_name, ${searchTerm}), similarity(m.generic_name, ${searchTerm})) DESC,
        m.brand_name ASC
      LIMIT 20
    `;
  }

  return rows.map((r) => ({
    id: r.id,
    brandName: r.brand_name,
    genericName: r.generic_name,
    strength: r.strength,
    dosageForm: r.dosage_form,
    barcode: r.barcode,
    packSize: r.pack_size,
    sellableStock: Number(r.sellable_stock),
    nextExpiry: formatDateOnly(r.next_expiry),
    unitPrice: formatDecimalString(r.unit_price),
  }));
}

export async function getMedicineDetail(
  actor: AuthenticatedUser,
  medicineId: string,
) {
  const medicine = await prisma.medicine.findFirst({
    where: { id: medicineId, pharmacyId: actor.pharmacyId },
    include: {
      category: { select: { id: true, name: true } },
      batches: {
        orderBy: { expiryDate: "asc" },
      },
    },
  });

  if (!medicine) {
    throw new AppError(404, "NOT_FOUND", "Medicine not found");
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const sellableStock = medicine.batches
    .filter((b) => b.expiryDate.toISOString().slice(0, 10) >= todayStr)
    .reduce((sum, b) => sum + b.quantity, 0);

  return {
    id: medicine.id,
    brandName: medicine.brandName,
    genericName: medicine.genericName,
    manufacturer: medicine.manufacturer,
    strength: medicine.strength,
    dosageForm: medicine.dosageForm,
    barcode: medicine.barcode,
    packSize: medicine.packSize,
    reorderLevel: medicine.reorderLevel,
    isControlled: medicine.isControlled,
    isActive: medicine.isActive,
    categoryId: medicine.categoryId,
    categoryName: medicine.category?.name ?? null,
    sellableStock,
    batches: medicine.batches.map((b) => ({
      id: b.id,
      batchNo: b.batchNo,
      expiryDate: b.expiryDate.toISOString().slice(0, 10),
      purchasePrice: b.purchasePrice.toFixed(2),
      salePrice: b.salePrice.toFixed(2),
      quantity: b.quantity,
      isExpired: b.expiryDate.toISOString().slice(0, 10) < todayStr,
    })),
  };
}

export async function createMedicine(
  actor: AuthenticatedUser,
  input: CreateMedicineInput,
) {
  await assertValidCategory(actor.pharmacyId, input.categoryId);

  const barcode = normalizeOptional(input.barcode);
  const strength = normalizeOptional(input.strength);
  const manufacturer = normalizeOptional(input.manufacturer);

  if (barcode) {
    const dupBarcode = await prisma.medicine.findFirst({
      where: { pharmacyId: actor.pharmacyId, barcode },
      select: { id: true },
    });
    if (dupBarcode) {
      throw new AppError(
        409,
        "DUPLICATE_BARCODE",
        "A medicine with this barcode already exists",
      );
    }
  }

  const dupMedicine = await prisma.medicine.findFirst({
    where: {
      pharmacyId: actor.pharmacyId,
      brandName: { equals: input.brandName, mode: "insensitive" },
      strength: strength ?? null,
      dosageForm: input.dosageForm,
    },
    select: { id: true },
  });
  if (dupMedicine) {
    throw new AppError(
      409,
      "DUPLICATE_MEDICINE",
      "A medicine with this brand name, strength, and dosage form already exists",
    );
  }

  const created = await prisma.medicine.create({
    data: {
      pharmacyId: actor.pharmacyId,
      categoryId: input.categoryId ?? null,
      brandName: input.brandName,
      genericName: input.genericName,
      manufacturer,
      strength,
      dosageForm: input.dosageForm,
      barcode,
      packSize: input.packSize,
      reorderLevel: input.reorderLevel,
      isControlled: input.isControlled,
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "MEDICINE_CREATED",
    entityType: "medicine",
    entityId: created.id,
    metadata: {
      brandName: created.brandName,
      dosageForm: created.dosageForm,
      strength: created.strength,
    },
  });

  return created;
}

export async function updateMedicine(
  actor: AuthenticatedUser,
  medicineId: string,
  input: UpdateMedicineInput,
) {
  const existing = await prisma.medicine.findFirst({
    where: { id: medicineId, pharmacyId: actor.pharmacyId },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "Medicine not found");
  }

  if (input.categoryId !== undefined) {
    await assertValidCategory(actor.pharmacyId, input.categoryId);
  }

  const nextBarcode =
    input.barcode !== undefined
      ? normalizeOptional(input.barcode)
      : existing.barcode;
  const nextStrength =
    input.strength !== undefined
      ? normalizeOptional(input.strength)
      : existing.strength;
  const nextBrand = input.brandName ?? existing.brandName;
  const nextForm = input.dosageForm ?? existing.dosageForm;

  if (nextBarcode && nextBarcode !== existing.barcode) {
    const dupBarcode = await prisma.medicine.findFirst({
      where: {
        pharmacyId: actor.pharmacyId,
        barcode: nextBarcode,
        id: { not: existing.id },
      },
      select: { id: true },
    });
    if (dupBarcode) {
      throw new AppError(
        409,
        "DUPLICATE_BARCODE",
        "A medicine with this barcode already exists",
      );
    }
  }

  const dupMed = await prisma.medicine.findFirst({
    where: {
      pharmacyId: actor.pharmacyId,
      brandName: { equals: nextBrand, mode: "insensitive" },
      strength: nextStrength ?? null,
      dosageForm: nextForm,
      id: { not: existing.id },
    },
    select: { id: true },
  });
  if (dupMed) {
    throw new AppError(
      409,
      "DUPLICATE_MEDICINE",
      "Another medicine with this brand name, strength, and dosage form already exists",
    );
  }

  const updated = await prisma.medicine.update({
    where: { id: existing.id },
    data: {
      ...(input.brandName !== undefined ? { brandName: input.brandName } : {}),
      ...(input.genericName !== undefined
        ? { genericName: input.genericName }
        : {}),
      ...(input.manufacturer !== undefined
        ? { manufacturer: normalizeOptional(input.manufacturer) }
        : {}),
      ...(input.categoryId !== undefined
        ? { categoryId: input.categoryId ?? null }
        : {}),
      ...(input.strength !== undefined ? { strength: nextStrength } : {}),
      ...(input.dosageForm !== undefined
        ? { dosageForm: input.dosageForm }
        : {}),
      ...(input.barcode !== undefined ? { barcode: nextBarcode } : {}),
      ...(input.packSize !== undefined ? { packSize: input.packSize } : {}),
      ...(input.reorderLevel !== undefined
        ? { reorderLevel: input.reorderLevel }
        : {}),
      ...(input.isControlled !== undefined
        ? { isControlled: input.isControlled }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "MEDICINE_UPDATED",
    entityType: "medicine",
    entityId: updated.id,
    metadata: {
      brandName: updated.brandName,
      isActive: updated.isActive,
    },
  });

  return updated;
}
