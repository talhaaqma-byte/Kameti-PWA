import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReconciliationPanel } from "./ReconciliationPanel";
import type { ReconciliationReadModel } from "@/lib/data/reads/report";
import type { BusinessDate } from "@/types/domain";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function buildReconciliation(
  overrides: Partial<ReconciliationReadModel> = {},
): ReconciliationReadModel {
  return {
    asOfDate: "2026-01-31" as BusinessDate,
    incomingPkr: "5000",
    outgoingPkr: "1500",
    cashPkr: "3500",
    declaredCutoverCashPkr: null,
    equationDifferencePkr: "0",
    orphanLedgerEntryCount: 0,
    ledgerSourceMismatchCount: 0,
    orphanDomainRowCount: 0,
    ...overrides,
  };
}

describe("ReconciliationPanel", () => {
  it("shows mismatch when equationDifference is not zero", () => {
    render(
      <ReconciliationPanel
        locale="en"
        asOfDate={"2026-01-31" as BusinessDate}
        reconciliation={buildReconciliation({
          cashPkr: "3400",
          equationDifferencePkr: "100",
        })}
      />,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(
      screen.getByText(/Mismatch detected/i),
    ).toBeInTheDocument();
  });

  it("shows integrity counts", () => {
    render(
      <ReconciliationPanel
        locale="en"
        asOfDate={"2026-01-31" as BusinessDate}
        reconciliation={buildReconciliation({
          orphanLedgerEntryCount: 1,
          ledgerSourceMismatchCount: 2,
          orphanDomainRowCount: 3,
        })}
      />,
    );

    expect(screen.getByText("Orphan ledger entries")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});
