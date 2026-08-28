import { describe, expect, it } from "vitest";
import {
  reconciliationQuerySchema,
  reportRangeSchema,
} from "@/schemas/report";

const groupId = "33333333-3333-4333-8333-333333333333";

describe("reportRangeSchema", () => {
  it("accepts valid from/to range", () => {
    const result = reportRangeSchema.safeParse({
      groupId,
      fromDate: "2026-01-01",
      toDate: "2026-01-31",
    });
    expect(result.success).toBe(true);
  });

  it("rejects inverted range", () => {
    const result = reportRangeSchema.safeParse({
      groupId,
      fromDate: "2026-02-01",
      toDate: "2026-01-01",
    });
    expect(result.success).toBe(false);
  });

  it("accepts equal from and to", () => {
    const result = reportRangeSchema.safeParse({
      groupId,
      fromDate: "2026-01-15",
      toDate: "2026-01-15",
    });
    expect(result.success).toBe(true);
  });
});

describe("reconciliationQuerySchema", () => {
  it("accepts as-of query", () => {
    const result = reconciliationQuerySchema.safeParse({
      groupId,
      asOfDate: "2026-01-31",
    });
    expect(result.success).toBe(true);
  });
});
