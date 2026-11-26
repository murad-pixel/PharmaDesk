import { DosageForm } from "@prisma/client";
import { z } from "zod";
import { paginationQuerySchema } from "@/server/middleware/validate";

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(2, "Category name is required").max(100),
  })
  .strict();

export const updateCategorySchema = createCategorySchema;

export const listMedicinesQuerySchema = paginationQuerySchema.extend({
  categoryId: z.string().uuid().optional(),
  dosageForm: z.nativeEnum(DosageForm).optional(),
  active: z.enum(["true", "false", "all"]).default("true"),
  lowStock: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const searchMedicinesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  barcode: z.string().trim().max(64).optional(),
});

export const createMedicineSchema = z
  .object({
    brandName: z.string().trim().min(1, "Brand name is required").max(150),
    genericName: z.string().trim().min(1, "Generic name is required").max(150),
    manufacturer: z.string().trim().max(150).optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    strength: z.string().trim().max(50).optional().nullable(),
    dosageForm: z.nativeEnum(DosageForm),
    barcode: z.string().trim().max(64).optional().nullable(),
    packSize: z.coerce.number().int().min(1).max(10000).default(1),
    reorderLevel: z.coerce.number().int().min(0).max(100000).default(10),
    isControlled: z.boolean().default(false),
  })
  .strict();

export const updateMedicineSchema = z
  .object({
    brandName: z.string().trim().min(1).max(150).optional(),
    genericName: z.string().trim().min(1).max(150).optional(),
    manufacturer: z.string().trim().max(150).optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    strength: z.string().trim().max(50).optional().nullable(),
    dosageForm: z.nativeEnum(DosageForm).optional(),
    barcode: z.string().trim().max(64).optional().nullable(),
    packSize: z.coerce.number().int().min(1).max(10000).optional(),
    reorderLevel: z.coerce.number().int().min(0).max(100000).optional(),
    isControlled: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "At least one field must be provided",
  });

export const commitImportSchema = z
  .object({
    importToken: z.string().trim().min(8).max(100),
  })
  .strict();

export type ListMedicinesQuery = z.infer<typeof listMedicinesQuerySchema>;
export type SearchMedicinesQuery = z.infer<typeof searchMedicinesQuerySchema>;
export type CreateMedicineInput = z.infer<typeof createMedicineSchema>;
export type UpdateMedicineInput = z.infer<typeof updateMedicineSchema>;
