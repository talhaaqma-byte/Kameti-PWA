import { describe, expect, it } from "vitest";
import {
  previewContributionSchema,
  recordContributionSchema,
} from "@/schemas/contribution";

describe("contribution schemas", () => {
  it("accepts a valid record contribution payload", () => {
    const result = recordContributionSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      participantId: "44444444-4444-4444-8444-444444444444",
      amountPkr: "5000",
      transactionDate: "2026-01-15",
      reference: "cash",
      notes: null,
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.success).toBe(true);
  });

  it("rejects zero amount", () => {
    const result = recordContributionSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      participantId: "44444444-4444-4444-8444-444444444444",
      amountPkr: "0",
      transactionDate: "2026-01-15",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.success).toBe(false);
  });

  it("accepts a preview payload", () => {
    const result = previewContributionSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      participantId: "44444444-4444-4444-8444-444444444444",
      amountPkr: "1500",
    });

    expect(result.success).toBe(true);
  });
});
