import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FinancialReportView } from "./FinancialReportView";
import type { PeriodReportReadModel } from "@/lib/data/reads/report";
import type { BusinessDate } from "@/types/domain";

function buildReport(
  overrides: Partial<PeriodReportReadModel> = {},
): PeriodReportReadModel {
  return {
    fromDate: "2026-01-01" as BusinessDate,
    toDate: "2026-01-31" as BusinessDate,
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
      {
        kind: "loan_disbursement",
        direction: "out",
        amountPkr: "300",
        entryCount: 1,
      },
    ],
    loanOutstandingPkr: "300",
    payoutOutstandingPkr: "200",
    stillToCollectPkr: "400",
    ...overrides,
  };
}

describe("FinancialReportView", () => {
  it("shows four stock labels", () => {
    render(<FinancialReportView locale="en" report={buildReport()} />);

    expect(
      screen.getByText("Money in the pool as of end"),
    ).toBeInTheDocument();
    expect(screen.getByText("People owe us")).toBeInTheDocument();
    expect(screen.getByText("We owe winners")).toBeInTheDocument();
    expect(screen.getByText("Still to collect")).toBeInTheDocument();
  });

  it("shows mismatch alert when reconciliation difference is not zero", () => {
    render(
      <FinancialReportView
        locale="en"
        report={buildReport({ reconciliationDifferencePkr: "50" })}
      />,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(
      screen.getByText(/Mismatch detected/i),
    ).toBeInTheDocument();
  });
});
