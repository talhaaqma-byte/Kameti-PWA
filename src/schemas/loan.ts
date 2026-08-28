import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";

export const createBorrowerSchema = commandMetaSchema
  .extend({
    kind: z.enum(["participant", "external"]),
    participantId: uuidSchema.nullable().optional(),
    displayName: boundedTextSchema(1, 160).nullable().optional(),
    phoneE164: z
      .string()
      .trim()
      .regex(/^\+[1-9][0-9]{7,14}$/)
      .nullable()
      .optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.kind === "participant" && !value.participantId) {
      ctx.addIssue({
        code: "custom",
        path: ["participantId"],
        message: "Participant is required",
      });
    }
    if (value.kind === "external" && !value.displayName) {
      ctx.addIssue({
        code: "custom",
        path: ["displayName"],
        message: "Name is required for external borrowers",
      });
    }
  });

export const issueLoanSchema = commandMetaSchema
  .extend({
    borrowerId: uuidSchema,
    loanNumber: boundedTextSchema(1, 40),
    principalPkr: pkrStringSchema,
    disbursedOn: businessDateSchema,
    notes: boundedTextSchema(0, 500).nullable().optional(),
  })
  .strict();

export const recordLoanRepaymentSchema = commandMetaSchema
  .extend({
    loanId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: boundedTextSchema(0, 120).nullable().optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
  })
  .strict();

export type CreateBorrowerInput = z.infer<typeof createBorrowerSchema>;
export type IssueLoanInput = z.infer<typeof issueLoanSchema>;
export type RecordLoanRepaymentInput = z.infer<typeof recordLoanRepaymentSchema>;
