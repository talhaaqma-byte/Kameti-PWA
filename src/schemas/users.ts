import { z } from "zod";

export const inviteUserSchema = z
  .object({
    groupId: z.uuid(),
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
    displayName: z.string().trim().min(1).max(120),
    role: z.enum(["admin", "operator"]),
  })
  .strict();

export const updateMembershipSchema = z
  .object({
    groupId: z.uuid(),
    membershipId: z.uuid(),
    role: z.enum(["admin", "operator"]),
    isActive: z.boolean(),
    expectedVersion: z.number().int().positive(),
    idempotencyKey: z.uuid(),
  })
  .strict();

export type InviteUserInput = z.infer<typeof inviteUserSchema>;
export type UpdateMembershipInput = z.infer<
  typeof updateMembershipSchema
>;
