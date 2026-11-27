import Decimal from "decimal.js";
import { prisma } from "@/server/db/prisma";
import { AppError } from "@/server/http/errors";
import type { AuthenticatedUser } from "@/server/middleware/auth";
import { recordAuditLog } from "@/server/modules/audit/audit.service";
import type { UpdateSettingsInput } from "./settings.schema";

export async function getSettings(actor: AuthenticatedUser) {
  const pharmacy = await prisma.pharmacy.findUnique({
    where: { id: actor.pharmacyId },
  });

  if (!pharmacy) {
    throw new AppError(404, "NOT_FOUND", "Pharmacy not found");
  }

  return {
    id: pharmacy.id,
    name: pharmacy.name,
    address: pharmacy.address,
    phone: pharmacy.phone,
    vatPercent: new Decimal(pharmacy.vatPercent).toFixed(2),
    cashierMaxDiscountPercent: new Decimal(pharmacy.cashierMaxDiscountPercent).toFixed(2),
    lowStockDefault: pharmacy.lowStockDefault,
    currency: pharmacy.currency,
  };
}

export async function updateSettings(
  actor: AuthenticatedUser,
  input: UpdateSettingsInput,
) {
  const updated = await prisma.pharmacy.update({
    where: { id: actor.pharmacyId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.vatPercent !== undefined
        ? { vatPercent: new Decimal(input.vatPercent).toFixed(2) }
        : {}),
      ...(input.cashierMaxDiscountPercent !== undefined
        ? { cashierMaxDiscountPercent: new Decimal(input.cashierMaxDiscountPercent).toFixed(2) }
        : {}),
      ...(input.lowStockDefault !== undefined
        ? { lowStockDefault: input.lowStockDefault }
        : {}),
    },
  });

  await recordAuditLog(prisma, {
    pharmacyId: actor.pharmacyId,
    userId: actor.id,
    action: "SETTINGS_UPDATED",
    entityType: "pharmacy",
    entityId: updated.id,
    metadata: { changes: input },
  });

  return {
    id: updated.id,
    name: updated.name,
    address: updated.address,
    phone: updated.phone,
    vatPercent: new Decimal(updated.vatPercent).toFixed(2),
    cashierMaxDiscountPercent: new Decimal(updated.cashierMaxDiscountPercent).toFixed(2),
    lowStockDefault: updated.lowStockDefault,
    currency: updated.currency,
  };
}
