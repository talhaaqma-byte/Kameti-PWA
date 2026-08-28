import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";

export const ledgerKindSchema = z.enum([
  "contribution",
  "loan_disbursement",
  "loan_repayment",
  "award_payout",
  "other_income",
  "other_expense",
  "cutover_cash",
  "reversal",
]);

export const ledgerFiltersSchema = z
  .object({
    fromDate: businessDateSchema,
    toDate: businessDateSchema,
    kinds: z.array(ledgerKindSchema).optional(),
  })
  .strict()
  .refine((value) => value.fromDate <= value.toDate, {
    message: "Start date must be on or before end date.",
    path: ["toDate"],
  });

const contributionReplacementSchema = z
  .object({
    type: z.literal("contribution"),
    participantId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: boundedTextSchema(0, 120).nullable().optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
    idempotencyKey: uuidSchema,
  })
  .strict();

const loanDisbursementReplacementSchema = z
  .object({
    type: z.literal("loanDisbursement"),
    borrowerId: uuidSchema,
    loanNumber: boundedTextSchema(1, 40),
    principalPkr: pkrStringSchema,
    disbursedOn: businessDateSchema,
    notes: boundedTextSchema(0, 500).nullable().optional(),
    idempotencyKey: uuidSchema,
  })
  .strict();

const loanRepaymentReplacementSchema = z
  .object({
    type: z.literal("loanRepayment"),
    loanId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: boundedTextSchema(0, 120).nullable().optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
    idempotencyKey: uuidSchema,
  })
  .strict();

const payoutReplacementSchema = z
  .object({
    type: z.literal("payout"),
    awardBeneficiaryId: uuidSchema,
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reference: boundedTextSchema(0, 120).nullable().optional(),
    notes: boundedTextSchema(0, 500).nullable().optional(),
    idempotencyKey: uuidSchema,
  })
  .strict();

const otherMoneyReplacementSchema = z
  .object({
    type: z.literal("otherMoney"),
    kind: z.enum(["income", "expense"]),
    amountPkr: pkrStringSchema,
    transactionDate: businessDateSchema,
    reason: boundedTextSchema(1, 500),
    reference: boundedTextSchema(0, 120).nullable().optional(),
    idempotencyKey: uuidSchema,
  })
  .strict();

export const replacementSchema = z.discriminatedUnion("type", [
  contributionReplacementSchema,
  loanDisbursementReplacementSchema,
  loanRepaymentReplacementSchema,
  payoutReplacementSchema,
  otherMoneyReplacementSchema,
]);

export const reverseFinancialEntrySchema = commandMetaSchema
  .extend({
    originalLedgerEntryId: uuidSchema,
    reversalDate: businessDateSchema,
    reason: boundedTextSchema(1, 500),
    replacement: replacementSchema.nullable().optional(),
  })
  .strict();

export type LedgerKind = z.infer<typeof ledgerKindSchema>;
export type LedgerFiltersInput = z.infer<typeof ledgerFiltersSchema>;
export type ReplacementInput = z.infer<typeof replacementSchema>;
export type ReverseFinancialEntryInput = z.infer<
  typeof reverseFinancialEntrySchema
>;
