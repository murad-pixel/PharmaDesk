import { PaymentMethod, SaleStatus } from "@prisma/client";
import { z } from "zod";
import { paginationQuerySchema } from "@/server/middleware/validate";

const moneyRegex = /^\d+(\.\d{1,2})?$/;

export const saleItemInputSchema = z
  .object({
    medicineId: z.string().uuid("Invalid medicine ID"),
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  })
  .strict();

export const saleDiscountSchema = z
  .object({
    type: z.enum(["PERCENT", "FIXED"]),
    value: z.string().regex(moneyRegex, "Discount value must be a valid positive number"),
  })
  .strict();

export const createSaleSchema = z
  .object({
    items: z.array(saleItemInputSchema).min(1, "Cart cannot be empty"),
    discount: saleDiscountSchema.optional().nullable(),
    paymentMethod: z.nativeEnum(PaymentMethod).default("CASH"),
    amountReceived: z
      .string()
      .regex(moneyRegex, "Amount received must be a valid amount")
      .optional()
      .nullable(),
    clientRequestId: z.string().uuid().optional().nullable(),
  })
  .strict();

export const voidSaleSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Void reason is required and must be at least 5 characters")
      .max(500),
  })
  .strict();

export const listSalesQuerySchema = paginationQuerySchema.extend({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.nativeEnum(SaleStatus).optional(),
  soldBy: z.string().uuid().optional(),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type VoidSaleInput = z.infer<typeof voidSaleSchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
