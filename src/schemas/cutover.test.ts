import { describe, expect, it } from "vitest";
import {
  activateCutoverSchema,
  createCutoverDraftSchema,
  cutoverActivationSchema,
} from "@/schemas/cutover";
import { CUTOVER_ACTIVATION_TOKEN } from "@/types/cutover";

describe("cutover schemas", () => {
  it("accepts a valid cutover draft payload", () => {
    const result = createCutoverDraftSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      asOfDate: "2026-01-15",
      declaredPhysicalCashPkr: "7000",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.success).toBe(true);
  });

  it("requires exact activation confirmation token", () => {
    const result = cutoverActivationSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      batchId: "22222222-2222-4222-8222-222222222222",
      inputHash: "a".repeat(64),
      expectedVersion: 3,
      confirmation: "ACTIVATE",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.success).toBe(true);
    expect(CUTOVER_ACTIVATION_TOKEN).toBe("ACTIVATE");
  });

  it("rejects activation when confirmation token differs", () => {
    const result = cutoverActivationSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      batchId: "22222222-2222-4222-8222-222222222222",
      inputHash: "a".repeat(64),
      expectedVersion: 3,
      confirmation: "activate",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.success).toBe(false);
  });

  it("requires a 64-char input hash for activation RPC input", () => {
    const result = activateCutoverSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      batchId: "22222222-2222-4222-8222-222222222222",
      inputHash: "short",
      expectedVersion: 3,
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.success).toBe(false);
  });
});
