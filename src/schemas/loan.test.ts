import { describe, expect, it } from "vitest";
import {
  calculateLoanOutstanding,
  validateRepaymentPreview,
} from "@/lib/domain/loan";
import {
  createBorrowerSchema,
  issueLoanSchema,
  recordLoanRepaymentSchema,
} from "@/schemas/loan";

describe("loan domain", () => {
  it("calculates outstanding principal", () => {
    expect(calculateLoanOutstanding("5000", "2000")).toBe("3000");
    expect(calculateLoanOutstanding("5000", "5000")).toBe("0");
  });

  it("rejects repayment above outstanding", () => {
    expect(validateRepaymentPreview("3001", "3000")).toEqual({
      ok: false,
      code: "REPAYMENT_EXCEEDS_OUTSTANDING",
    });
    expect(validateRepaymentPreview("3000", "3000")).toEqual({ ok: true });
  });
});

describe("loan schemas", () => {
  it("accepts participant borrower", () => {
    const result = createBorrowerSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      kind: "participant",
      participantId: "44444444-4444-4444-8444-444444444444",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });

  it("requires name for external borrower", () => {
    const result = createBorrowerSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      kind: "external",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(false);
  });

  it("accepts issue loan payload", () => {
    const result = issueLoanSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      borrowerId: "44444444-4444-4444-8444-444444444444",
      loanNumber: "LN-1",
      principalPkr: "2500",
      disbursedOn: "2026-01-15",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });

  it("accepts repayment payload", () => {
    const result = recordLoanRepaymentSchema.safeParse({
      groupId: "33333333-3333-4333-8333-333333333333",
      loanId: "55555555-5555-4555-8555-555555555555",
      amountPkr: "500",
      transactionDate: "2026-01-16",
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.success).toBe(true);
  });
});
