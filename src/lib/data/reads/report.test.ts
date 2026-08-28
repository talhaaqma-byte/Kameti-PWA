import { describe, expect, it } from "vitest";
import { parsePeriodReport } from "./report";

const baseReport = {
  fromDate: "2026-01-01",
  toDate: "2026-01-31",
  openingCashPkr: "1000",
  closingCashPkr: "1500",
  periodIncomingPkr: "800",
  periodOutgoingPkr: "300",
  periodNetPkr: "500",
  reconciliationDifferencePkr: "0",
  categories: [
    {
      kind: "contribution",
      direction: "in",
      amountPkr: "800",
      entryCount: 2,
    },
  ],
  loanOutstandingPkr: "300",
  payoutOutstandingPkr: "200",
  stillToCollectPkr: "400",
};

describe("parsePeriodReport", () => {
  it("parses stillToCollectPkr", () => {
    const parsed = parsePeriodReport(baseReport);
    expect(parsed).not.toBeNull();
    expect(parsed?.stillToCollectPkr).toBe("400");
  });

  it("rejects payload missing stillToCollectPkr", () => {
    const { stillToCollectPkr: _removed, ...withoutStill } = baseReport;
    void _removed;
    expect(parsePeriodReport(withoutStill)).toBeNull();
  });
});
