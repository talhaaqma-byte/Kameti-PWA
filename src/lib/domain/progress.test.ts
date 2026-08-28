import { describe, expect, it } from "vitest";
import { parseBusinessDate } from "@/lib/dates/business-date";
import {
  calculateAheadBehindPkr,
  calculateExpectedByDatePkr,
  calculateUnpaidPkr,
  inclusiveDaysBetween,
} from "./progress";

describe("progress domain", () => {
  it("counts inclusive calendar days", () => {
    expect(
      inclusiveDaysBetween(
        parseBusinessDate("2026-01-01"),
        parseBusinessDate("2026-01-01"),
      ),
    ).toBe(1);
    expect(
      inclusiveDaysBetween(
        parseBusinessDate("2026-01-01"),
        parseBusinessDate("2026-01-30"),
      ),
    ).toBe(30);
    expect(
      inclusiveDaysBetween(
        parseBusinessDate("2026-02-01"),
        parseBusinessDate("2026-02-28"),
      ),
    ).toBe(28);
  });

  it("prorates obligation over the cycle span and clamps at obligation", () => {
    expect(
      calculateExpectedByDatePkr(
        "3000",
        parseBusinessDate("2026-01-01"),
        parseBusinessDate("2026-01-30"),
        parseBusinessDate("2026-01-15"),
      ),
    ).toBe("1500");

    expect(
      calculateExpectedByDatePkr(
        "3000",
        parseBusinessDate("2026-01-01"),
        parseBusinessDate("2026-01-28"),
        parseBusinessDate("2026-01-28"),
      ),
    ).toBe("3000");

    expect(
      calculateExpectedByDatePkr(
        "3000",
        parseBusinessDate("2026-01-01"),
        parseBusinessDate("2026-01-31"),
        parseBusinessDate("2025-12-31"),
      ),
    ).toBe("0");
  });

  it("uses floor division for short cycles", () => {
    expect(
      calculateExpectedByDatePkr(
        "3000",
        parseBusinessDate("2026-01-01"),
        parseBusinessDate("2026-01-28"),
        parseBusinessDate("2026-01-01"),
      ),
    ).toBe("107");
  });

  it("derives unpaid, ahead, and behind amounts", () => {
    expect(calculateUnpaidPkr("3000", "1200")).toBe("1800");
    expect(calculateUnpaidPkr("3000", "3000")).toBe("0");

    expect(calculateAheadBehindPkr("1500", "1200")).toEqual({
      aheadPkr: "300",
      behindPkr: "0",
    });
    expect(calculateAheadBehindPkr("900", "1200")).toEqual({
      aheadPkr: "0",
      behindPkr: "300",
    });
  });
});
