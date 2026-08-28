import { z } from "zod";
import {
  boundedTextSchema,
  commandMetaSchema,
  pkrStringSchema,
  uuidSchema,
} from "@/schemas/common";

export const addSharePositionSchema = commandMetaSchema
  .extend({
    participantId: uuidSchema,
    positionCode: boundedTextSchema(1, 40),
    dailyRatePkr: pkrStringSchema,
    startsCycleNo: z.number().int().min(1).max(120),
    reason: boundedTextSchema(1, 500),
  })
  .strict();

export const schedulePositionRateSchema = commandMetaSchema
  .extend({
    positionId: uuidSchema,
    newDailyRatePkr: pkrStringSchema,
    effectiveCycleNo: z.number().int().min(1).max(120),
    reason: boundedTextSchema(1, 500),
  })
  .strict();

export const transferSharePositionSchema = commandMetaSchema
  .extend({
    positionId: uuidSchema,
    toParticipantId: uuidSchema,
    effectiveCycleNo: z.number().int().min(1).max(120),
    reason: boundedTextSchema(1, 500),
  })
  .strict();

export type AddSharePositionInput = z.infer<typeof addSharePositionSchema>;
export type SchedulePositionRateInput = z.infer<
  typeof schedulePositionRateSchema
>;
export type TransferSharePositionInput = z.infer<
  typeof transferSharePositionSchema
>;
