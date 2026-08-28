import { z } from "zod";
import {
  boundedTextSchema,
  groupIdSchema,
  idempotencyKeySchema,
  uuidSchema,
} from "@/schemas/common";
import { initialPositionSchema } from "@/schemas/cycle";

const phoneE164Schema = z
  .string()
  .trim()
  .regex(/^\+[1-9][0-9]{7,14}$/, "Must be E.164 phone format")
  .nullable()
  .optional();

export const createParticipantSchema = z
  .object({
    groupId: groupIdSchema,
    displayName: boundedTextSchema(1, 160),
    phoneE164: phoneE164Schema,
    participantNumber: boundedTextSchema(1, 30),
    enrolledFromCycleNo: z.number().int().min(1).max(120),
    initialPositions: z.array(initialPositionSchema).max(20).default([]),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export const updatePersonSchema = z
  .object({
    groupId: groupIdSchema,
    personId: uuidSchema,
    displayName: boundedTextSchema(1, 160),
    phoneE164: phoneE164Schema,
    notes: z.string().max(1000).nullable().optional(),
    expectedVersion: z.number().int().positive(),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export type CreateParticipantInput = z.infer<typeof createParticipantSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
