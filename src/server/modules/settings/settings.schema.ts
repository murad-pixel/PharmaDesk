import { z } from "zod";

const percentRegex = /^\d+(\.\d{1,2})?$/;

export const updateSettingsSchema = z
  .object({
    name: z.string().trim().min(2, "Pharmacy name is required").max(150).optional(),
    address: z.string().trim().max(500).optional().nullable(),
    phone: z.string().trim().max(30).optional().nullable(),
    vatPercent: z
      .string()
      .regex(percentRegex, "VAT percent must be a valid positive percentage (0-100)")
      .refine((v) => Number(v) >= 0 && Number(v) <= 100, "VAT percent must be 0-100")
      .optional(),
    cashierMaxDiscountPercent: z
      .string()
      .regex(percentRegex, "Cashier max discount must be 0-100")
      .refine((v) => Number(v) >= 0 && Number(v) <= 100, "Cashier max discount must be 0-100")
      .optional(),
    lowStockDefault: z.coerce.number().int().min(1).max(100000).optional(),
  })
  .strict();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
