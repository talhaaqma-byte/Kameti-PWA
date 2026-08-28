import { z } from "zod";

export const uuidSchema = z.uuid();

export const groupIdSchema = uuidSchema;

export const idempotencyKeySchema = uuidSchema;

export const businessDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Must be a real calendar date");

export const pkrStringSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d*$/, "Must be a positive whole-PKR amount");

export const pkrNonnegativeStringSchema = z
  .string()
  .trim()
  .regex(/^(0|[1-9]\d*)$/, "Must be a non-negative whole-PKR amount");

export function boundedTextSchema(
  minLength: number,
  maxLength: number,
): z.ZodType<string> {
  return z.string().trim().min(minLength).max(maxLength);
}

export const commandMetaSchema = z
  .object({
    groupId: groupIdSchema,
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

export type CommandMetaInput = z.infer<typeof commandMetaSchema>;
