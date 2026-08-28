import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";

export const recordContributionSchema = commandMetaSchema
  .extend({
    participantId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: boundedTextSchema(0, 120).nullable().optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
  })
  .strict();

export const previewContributionSchema = z
  .object({
    groupId: commandMetaSchema.shape.groupId,
    participantId: uuidSchema,
    amountPkr: pkrStringSchema,
  })
  .strict();

export type RecordContributionInput = z.infer<typeof recordContributionSchema>;
export type PreviewContributionInput = z.infer<typeof previewContributionSchema>;
