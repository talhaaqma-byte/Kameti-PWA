import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  groupIdSchema,
  idempotencyKeySchema,
  pkrNonnegativeStringSchema,
  pkrStringSchema,
} from "@/schemas/common";
import { CUTOVER_ACTIVATION_TOKEN } from "@/types/cutover";

export const cutoverLineKindSchema = z.enum([
  "participant_contribution",
  "historical_award",
  "historical_payout",
  "loan_outstanding",
  "historical_other_income",
  "historical_other_expense",
]);

export const createCutoverDraftSchema = commandMetaSchema
  .extend({
    asOfDate: businessDateSchema,
    declaredPhysicalCashPkr: pkrNonnegativeStringSchema,
  })
  .strict();

export const upsertCutoverLineSchema = commandMetaSchema
  .extend({
    batchId: z.uuid(),
    lineId: z.uuid().nullable(),
    lineKind: cutoverLineKindSchema,
    amountPkr: pkrStringSchema,
    effectiveDate: businessDateSchema,
    participantId: z.uuid().nullable(),
    sourceReference: boundedTextSchema(0, 120).nullable(),
    metadata: z.record(z.string(), z.unknown()),
    expectedBatchVersion: z.number().int().positive(),
  })
  .strict();

export const deleteCutoverLineSchema = commandMetaSchema
  .extend({
    batchId: z.uuid(),
    lineId: z.uuid(),
    expectedBatchVersion: z.number().int().positive(),
  })
  .strict();

export const validateCutoverSchema = commandMetaSchema
  .extend({
    batchId: z.uuid(),
    expectedVersion: z.number().int().positive(),
  })
  .strict();

export const activateCutoverSchema = commandMetaSchema
  .extend({
    batchId: z.uuid(),
    inputHash: z.string().regex(/^[0-9a-f]{64}$/),
    expectedVersion: z.number().int().positive(),
  })
  .strict();

export const cutoverOverviewStepSchema = z
  .object({
    asOfDate: businessDateSchema,
    declaredPhysicalCashPkr: pkrNonnegativeStringSchema,
  })
  .strict();

export const cutoverContributionLineSchema = z
  .object({
    participantId: z.uuid(),
    amountPkr: pkrStringSchema,
    effectiveDate: businessDateSchema,
    sourceReference: boundedTextSchema(0, 120).optional(),
  })
  .strict();

export const cutoverAwardLineSchema = z
  .object({
    cycleId: z.uuid(),
    positionIds: z.array(z.uuid()).min(1),
    amountPkr: pkrStringSchema,
    effectiveDate: businessDateSchema,
    sourceReference: boundedTextSchema(0, 120).optional(),
  })
  .strict();

export const cutoverPayoutLineSchema = z
  .object({
    cycleId: z.uuid(),
    personId: z.uuid(),
    amountPkr: pkrStringSchema,
    effectiveDate: businessDateSchema,
    sourceReference: boundedTextSchema(0, 120).optional(),
  })
  .strict();

export const cutoverLoanLineSchema = z
  .object({
    participantId: z.uuid(),
    amountPkr: pkrStringSchema,
    effectiveDate: businessDateSchema,
    loanNumber: boundedTextSchema(1, 40),
    sourceReference: boundedTextSchema(0, 120).optional(),
  })
  .strict();

export const cutoverOtherLineSchema = z
  .object({
    direction: z.enum(["income", "expense"]),
    amountPkr: pkrStringSchema,
    effectiveDate: businessDateSchema,
    reason: boundedTextSchema(1, 500),
    sourceReference: boundedTextSchema(0, 120).optional(),
  })
  .strict();

export const cutoverActivationSchema = z
  .object({
    groupId: groupIdSchema,
    batchId: z.uuid(),
    inputHash: z.string().regex(/^[0-9a-f]{64}$/),
    expectedVersion: z.number().int().positive(),
    confirmation: z.literal(CUTOVER_ACTIVATION_TOKEN),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export type CreateCutoverDraftInput = z.infer<typeof createCutoverDraftSchema>;
export type UpsertCutoverLineInput = z.infer<typeof upsertCutoverLineSchema>;
export type DeleteCutoverLineInput = z.infer<typeof deleteCutoverLineSchema>;
export type ValidateCutoverInput = z.infer<typeof validateCutoverSchema>;
export type ActivateCutoverInput = z.infer<typeof activateCutoverSchema>;
export type CutoverOverviewStepInput = z.infer<typeof cutoverOverviewStepSchema>;
export type CutoverContributionLineInput = z.infer<
  typeof cutoverContributionLineSchema
>;
export type CutoverAwardLineInput = z.infer<typeof cutoverAwardLineSchema>;
export type CutoverPayoutLineInput = z.infer<typeof cutoverPayoutLineSchema>;
export type CutoverLoanLineInput = z.infer<typeof cutoverLoanLineSchema>;
export type CutoverOtherLineInput = z.infer<typeof cutoverOtherLineSchema>;
export type CutoverActivationInput = z.infer<typeof cutoverActivationSchema>;
