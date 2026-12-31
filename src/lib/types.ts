import { z } from "zod";

export const PointCategorySchema = z.enum([
  "deliverable",
  "feature",
  "constraint",
  "date",
  "responsibility",
  "style",
  "content",
]);
export type PointCategory = z.infer<typeof PointCategorySchema>;

export const PointLabelSchema = z.enum(["confirmed", "unclear", "missing"]);
export type PointLabel = z.infer<typeof PointLabelSchema>;

export const PointPrioritySchema = z.enum(["high", "medium", "low"]);
export type PointPriority = z.infer<typeof PointPrioritySchema>;

export const PointQuoteSourceSchema = z.enum(["request", "reply"]);
export type PointQuoteSource = z.infer<typeof PointQuoteSourceSchema>;

export const PointSchema = z.object({
  id: z.string(),
  category: PointCategorySchema,
  label: PointLabelSchema,
  statement: z.string(),
  quote: z.string().nullable(),
  source: PointQuoteSourceSchema.optional(),
  question: z.string().nullable(),
  priority: PointPrioritySchema,
});
export type Point = z.infer<typeof PointSchema>;

export const WarningSchema = z.object({
  id: z.string(),
  message: z.string(),
  pointIds: z.array(z.string()),
  quotes: z.array(z.string()).optional(),
});
export type Warning = z.infer<typeof WarningSchema>;

export const AnalyzeResultSchema = z.object({
  points: z.array(PointSchema),
  warnings: z.array(WarningSchema),
});
export type AnalyzeResult = z.infer<typeof AnalyzeResultSchema>;

export const ChangeTypeSchema = z.enum(["added", "updated", "removed"]);
export type ChangeType = z.infer<typeof ChangeTypeSchema>;

export const ChangeSchema = z.object({
  pointId: z.string(),
  type: ChangeTypeSchema,
  before: PointSchema.optional(),
  after: PointSchema.optional(),
});
export type Change = z.infer<typeof ChangeSchema>;
