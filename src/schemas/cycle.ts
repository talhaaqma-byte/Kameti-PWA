import { z } from "zod";
import {
  boundedTextSchema,
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
} from "@/schemas/common";

export const createCycleSchema = commandMetaSchema
  .extend({
    cycleNo: z.number().int().min(1).max(120),
    startDate: businessDateSchema,
    endDate: businessDateSchema,
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export const updateDraftCycleSchema = commandMetaSchema
  .extend({
    cycleId: z.uuid(),
    startDate: businessDateSchema,
    endDate: businessDateSchema,
    expectedVersion: z.number().int().positive(),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export const activateCycleSchema = commandMetaSchema
  .extend({
    cycleId: z.uuid(),
  })
  .strict();

export const closeCycleSchema = commandMetaSchema
  .extend({
    cycleId: z.uuid(),
    closedOn: businessDateSchema,
  })
  .strict();

export type CreateCycleInput = z.infer<typeof createCycleSchema>;
export type UpdateDraftCycleInput = z.infer<typeof updateDraftCycleSchema>;
export type ActivateCycleInput = z.infer<typeof activateCycleSchema>;
export type CloseCycleInput = z.infer<typeof closeCycleSchema>;

export const initialPositionSchema = z
  .object({
    positionCode: boundedTextSchema(1, 40),
    dailyRatePkr: pkrStringSchema,
  })
  .strict();

export type InitialPositionInput = z.infer<typeof initialPositionSchema>;
