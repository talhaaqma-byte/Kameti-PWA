import { describe, expect, it } from "vitest";
import {
  calculateRemainingEntitlement,
  ratesMatchFullShare,
  sumSelectedShareRates,
} from "@/lib/domain/award-preview";
import { confirmAwardSchema, recordPayoutSchema } from "@/schemas/award";

describe("award preview domain", () => {
  it("sums selected daily rates", () => {
    expect(sumSelectedShareRates(["600", "400"])).toBe("1000");
  });

  it("matches full share exactly", () => {
    expect(ratesMatchFullShare(["600", "400"], "1000")).toBe(true);
    expect(ratesMatchFullShare(["500", "400"], "1000")).toBe(false);
  });

  it("calculates remaining entitlement", () => {
    expect(calculateRemainingEntitlement("60000", "15000")).toBe("45000");
    expect(calculateRemainingEntitlement("1000", "1000")).toBe("0");
  });
});

describe("award schemas", () => {
  it("accepts confirm award payload", () => {
    const result = confirmAwardSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      cycleId: "44444444-4444-4444-8444-444444444444",
      positionIds: ["55555555-5555-4555-8555-555555555555"],
      confirmedOn: "2026-01-15",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });

  it("rejects duplicate position ids", () => {
    const result = confirmAwardSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      cycleId: "44444444-4444-4444-8444-444444444444",
      positionIds: [
        "55555555-5555-4555-8555-555555555555",
        "55555555-5555-4555-8555-555555555555",
      ],
      confirmedOn: "2026-01-15",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(false);
  });

  it("accepts payout payload", () => {
    const result = recordPayoutSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      awardBeneficiaryId: "66666666-6666-4666-8666-666666666666",
      amountPkr: "5000",
      transactionDate: "2026-01-16",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });
});
