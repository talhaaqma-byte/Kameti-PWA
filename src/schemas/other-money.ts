import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
} from "@/schemas/common";

export const otherMoneyKindSchema = z.enum(["income", "expense"]);

export const recordOtherMoneySchema = commandMetaSchema
  .extend({
    kind: otherMoneyKindSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reason: boundedTextSchema(1, 500),
    reference: boundedTextSchema(0, 120).nullable().optional(),
  })
  .strict();

export type OtherMoneyKind = z.infer<typeof otherMoneyKindSchema>;
export type RecordOtherMoneyInput = z.infer<typeof recordOtherMoneySchema>;
