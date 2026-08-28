import { describe, expect, it } from "vitest";
import {
  ledgerFiltersSchema,
  reverseFinancialEntrySchema,
} from "@/schemas/ledger";

const groupId = "33333333-3333-4333-8333-333333333333";
const entryId = "55555555-5555-4555-8555-555555555555";
const idempotencyKey = "11111111-1111-4111-8111-111111111111";
const replacementKey = "22222222-2222-4222-8222-222222222222";

describe("ledgerFiltersSchema", () => {
  it("accepts valid range", () => {
    const result = ledgerFiltersSchema.safeParse({
      fromDate: "2026-01-01",
      toDate: "2026-01-31",
    });
    expect(result.success).toBe(true);
  });

  it("rejects inverted range", () => {
    const result = ledgerFiltersSchema.safeParse({
      fromDate: "2026-02-01",
      toDate: "2026-01-01",
    });
    expect(result.success).toBe(false);
  });
});

describe("reverseFinancialEntrySchema", () => {
  it("accepts reverse-only payload", () => {
    const result = reverseFinancialEntrySchema.safeParse({
      groupId,
      originalLedgerEntryId: entryId,
      reversalDate: "2026-01-20",
      reason: "Posted to wrong date",
      idempotencyKey,
    });
    expect(result.success).toBe(true);
  });

  it("accepts otherMoney replacement", () => {
    const result = reverseFinancialEntrySchema.safeParse({
      groupId,
      originalLedgerEntryId: entryId,
      reversalDate: "2026-01-20",
      reason: "Wrong amount",
      idempotencyKey,
      replacement: {
        type: "otherMoney",
        kind: "expense",
        amountPkr: "250",
        transactionDate: "2026-01-18",
        reason: "Corrected stationery expense",
        idempotencyKey: replacementKey,
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts contribution replacement", () => {
    const result = reverseFinancialEntrySchema.safeParse({
      groupId,
      originalLedgerEntryId: entryId,
      reversalDate: "2026-01-20",
      reason: "Wrong participant",
      idempotencyKey,
      replacement: {
        type: "contribution",
        participantId: "44444444-4444-4444-8444-444444444444",
        amountPkr: "1000",
        transactionDate: "2026-01-18",
        idempotencyKey: replacementKey,
      },
    });
    expect(result.success).toBe(true);
  });

  it("rejects replacement without type", () => {
    const result = reverseFinancialEntrySchema.safeParse({
      groupId,
      originalLedgerEntryId: entryId,
      reversalDate: "2026-01-20",
      reason: "Fix",
      idempotencyKey,
      replacement: {
        amountPkr: "100",
        idempotencyKey: replacementKey,
      },
    });
    expect(result.success).toBe(false);
  });
});
