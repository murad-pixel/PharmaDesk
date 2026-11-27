import { z } from "zod";

export const reportDateRangeQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  format: z.enum(["json", "csv"]).default("json"),
});

export const topMedicinesQuerySchema = reportDateRangeQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(10),
  by: z.enum(["quantity", "revenue"]).default("quantity"),
});

export type ReportDateRangeQuery = z.infer<typeof reportDateRangeQuerySchema>;
export type TopMedicinesQuery = z.infer<typeof topMedicinesQuerySchema>;
