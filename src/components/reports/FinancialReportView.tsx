import type { ReactElement } from "react";
import { ReportBreakdown } from "@/components/reports/ReportBreakdown";
import { isExactlyReconciled } from "@/lib/domain/reconciliation";
import type { PeriodReportReadModel } from "@/lib/data/reads/report";
import { formatPkr } from "@/lib/money/pkr";
import type {
  PkrNonnegativeString,
  SupportedLocale,
} from "@/types/domain";

interface FinancialReportViewProps {
  locale: string;
  report: PeriodReportReadModel;
}

interface StockRow {
  label: string;
  amountPkr: string;
}

export function FinancialReportView({
  locale,
  report,
}: FinancialReportViewProps): ReactElement {
  const moneyLocale = (locale === "ur" ? "ur" : "en") as SupportedLocale;
  const incoming = report.categories.filter((c) => c.direction === "in");
  const outgoing = report.categories.filter((c) => c.direction === "out");
  const reconciled = isExactlyReconciled(
    report.reconciliationDifferencePkr as PkrNonnegativeString,
  );

  const stocks: StockRow[] = [
    {
      label: "Money in the pool as of end",
      amountPkr: report.closingCashPkr,
    },
    {
      label: "People owe us",
      amountPkr: report.loanOutstandingPkr,
    },
    {
      label: "We owe winners",
      amountPkr: report.payoutOutstandingPkr,
    },
    {
      label: "Still to collect",
      amountPkr: report.stillToCollectPkr,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-950">Cash movement</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <dt className="text-sm text-slate-600">Opening cash</dt>
            <dd className="mt-1 text-base font-semibold text-slate-950">
              {formatPkr(
                report.openingCashPkr as PkrNonnegativeString,
                moneyLocale,
              )}
            </dd>
          </div>
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <dt className="text-sm text-slate-600">Closing cash</dt>
            <dd className="mt-1 text-base font-semibold text-slate-950">
              {formatPkr(
                report.closingCashPkr as PkrNonnegativeString,
                moneyLocale,
              )}
            </dd>
          </div>
        </dl>

        <ReportBreakdown
          locale={locale}
          title="Money in"
          totalPkr={report.periodIncomingPkr}
          categories={incoming}
          fromDate={report.fromDate}
          toDate={report.toDate}
        />

        <ReportBreakdown
          locale={locale}
          title="Money out"
          totalPkr={report.periodOutgoingPkr}
          categories={outgoing}
          fromDate={report.fromDate}
          toDate={report.toDate}
        />
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
        <h2 className="text-lg font-semibold text-slate-950">
          Stocks as of end date
        </h2>
        <p className="text-sm text-slate-600">
          Outstanding figures are as of the report end date. They are not period
          cash flows and must not be added to money in the pool.
        </p>
        <ul className="space-y-2">
          {stocks.map((stock) => (
            <li
              key={stock.label}
              className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3"
            >
              <span className="text-sm font-medium text-slate-800">
                {stock.label}
              </span>
              <span className="shrink-0 text-sm font-semibold text-slate-950">
                {formatPkr(
                  stock.amountPkr as PkrNonnegativeString,
                  moneyLocale,
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        className={
          reconciled
            ? "rounded-3xl border border-emerald-200 bg-emerald-50 p-6"
            : "rounded-3xl border-2 border-red-500 bg-red-50 p-6"
        }
        role={reconciled ? undefined : "alert"}
        aria-live={reconciled ? undefined : "assertive"}
      >
        <h2
          className={
            reconciled
              ? "text-lg font-semibold text-emerald-950"
              : "text-lg font-semibold text-red-900"
          }
        >
          Reconciliation difference
        </h2>
        <p
          className={
            reconciled
              ? "mt-2 text-sm text-emerald-900"
              : "mt-2 text-sm font-medium text-red-800"
          }
        >
          {reconciled
            ? "Ledger equation balances for this range."
            : "Mismatch detected. This value is calculated and cannot be edited."}
        </p>
        <p
          className={
            reconciled
              ? "mt-3 text-2xl font-semibold text-emerald-950"
              : "mt-3 text-2xl font-semibold text-red-900"
          }
        >
          {formatPkr(
            report.reconciliationDifferencePkr as PkrNonnegativeString,
            moneyLocale,
          )}
        </p>
      </section>
    </div>
  );
}
