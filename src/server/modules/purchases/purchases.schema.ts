import { z } from "zod";
import { paginationQuerySchema } from "@/server/middleware/validate";

const moneyRegex = /^\d+(\.\d{1,2})?$/;

export const purchaseItemInputSchema = z
  .object({
    medicineId: z.string().uuid("Invalid medicine ID"),
    batchNo: z.string().trim().min(1, "Batch number is required").max(60),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must be YYYY-MM-DD"),
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
    unitCost: z
      .string()
      .regex(moneyRegex, "Unit cost must be a valid positive amount (e.g. 10.50)"),
    salePrice: z
      .string()
      .regex(moneyRegex, "Sale price must be a valid positive amount (e.g. 12.00)"),
  })
  .strict();

export const createPurchaseSchema = z
  .object({
    supplierId: z.string().uuid("Invalid supplier ID"),
    supplierInvoiceNo: z.string().trim().max(60).optional().nullable(),
    purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Purchase date must be YYYY-MM-DD"),
    paidAmount: z
      .string()
      .regex(moneyRegex, "Paid amount must be a valid amount")
      .default("0.00"),
    items: z
      .array(purchaseItemInputSchema)
      .min(1, "At least one purchase item is required"),
  })
  .strict();

export const updatePurchasePaymentSchema = z
  .object({
    paidAmount: z
      .string()
      .regex(moneyRegex, "Paid amount must be a valid amount"),
  })
  .strict();

export const listPurchasesQuerySchema = paginationQuerySchema.extend({
  supplierId: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type UpdatePurchasePaymentInput = z.infer<typeof updatePurchasePaymentSchema>;
export type ListPurchasesQuery = z.infer<typeof listPurchasesQuerySchema>;
