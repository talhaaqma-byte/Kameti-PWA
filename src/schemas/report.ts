import { z } from "zod";
import { businessDateSchema, groupIdSchema } from "@/schemas/common";

export const reportRangeSchema = z
  .object({
    groupId: groupIdSchema,
    fromDate: businessDateSchema,
    toDate: businessDateSchema,
  })
  .strict()
  .refine((value) => value.fromDate <= value.toDate, {
    message: "Start date must be on or before end date.",
    path: ["toDate"],
  });

export const reconciliationQuerySchema = z
  .object({
    groupId: groupIdSchema,
    asOfDate: businessDateSchema,
  })
  .strict();

export type ReportRangeInput = z.infer<typeof reportRangeSchema>;
export type ReconciliationQueryInput = z.infer<
  typeof reconciliationQuerySchema
>;
