import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";

export const confirmAwardSchema = commandMetaSchema
  .extend({
    cycleId: uuidSchema,
    positionIds: z.array(uuidSchema).min(1).max(120),
    confirmedOn: businessDateSchema,
    notes: boundedTextSchema(0, 500).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const unique = new Set(value.positionIds);
    if (unique.size !== value.positionIds.length) {
      ctx.addIssue({
        code: "custom",
        path: ["positionIds"],
        message: "Position IDs must be unique",
      });
    }
  });

export const recordPayoutSchema = commandMetaSchema
  .extend({
    awardBeneficiaryId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: boundedTextSchema(0, 120).nullable().optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
  })
  .strict();

export type ConfirmAwardInput = z.infer<typeof confirmAwardSchema>;
export type RecordPayoutInput = z.infer<typeof recordPayoutSchema>;
