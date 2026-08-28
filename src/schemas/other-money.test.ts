import { describe, expect, it } from "vitest";
import { recordOtherMoneySchema } from "@/schemas/other-money";

describe("recordOtherMoneySchema", () => {
  it("accepts income payload", () => {
    const result = recordOtherMoneySchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      kind: "income",
      amountPkr: "1500",
      transactionDate: "2026-01-15",
      reason: "Bank interest",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });

  it("requires reason", () => {
    const result = recordOtherMoneySchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      kind: "expense",
      amountPkr: "100",
      transactionDate: "2026-01-15",
      reason: "",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(false);
  });

  it("rejects zero amount", () => {
    const result = recordOtherMoneySchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      kind: "expense",
      amountPkr: "0",
      transactionDate: "2026-01-15",
      reason: "Fee",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(false);
  });
});
