import { z } from "zod";
import { paginationQuerySchema } from "@/server/middleware/validate";

export const listBatchesQuerySchema = paginationQuerySchema.extend({
  medicineId: z.string().uuid().optional(),
  expiry: z.enum(["expired", "30", "60", "90"]).optional(),
  inStock: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const adjustStockSchema = z
  .object({
    batchId: z.string().uuid("Invalid batch ID"),
    quantityChange: z.coerce
      .number()
      .int()
      .refine((val) => val !== 0, "Quantity change cannot be zero"),
    reason: z
      .string()
      .trim()
      .min(5, "Reason is required and must be at least 5 characters")
      .max(500),
  })
  .strict();

export const writeOffExpiredSchema = z
  .object({
    batchIds: z
      .array(z.string().uuid("Invalid batch ID"))
      .min(1, "At least one batch ID is required"),
    reason: z
      .string()
      .trim()
      .min(5, "Reason is required and must be at least 5 characters")
      .max(500),
  })
  .strict();

export type ListBatchesQuery = z.infer<typeof listBatchesQuerySchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type WriteOffExpiredInput = z.infer<typeof writeOffExpiredSchema>;
