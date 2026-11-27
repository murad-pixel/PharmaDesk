import { z } from "zod";
import { paginationQuerySchema } from "@/server/middleware/validate";

export const listSuppliersQuerySchema = paginationQuerySchema.extend({
  active: z.enum(["true", "false", "all"]).default("true"),
});

export const createSupplierSchema = z
  .object({
    name: z.string().trim().min(1, "Supplier name is required").max(150),
    phone: z.string().trim().max(30).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
  })
  .strict();

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    phone: z.string().trim().max(30).optional().nullable(),
    address: z.string().trim().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict();

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
