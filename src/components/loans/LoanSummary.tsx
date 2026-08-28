import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { PkrNonnegativeString } from "@/types/domain";

interface LoanSummaryProps {
  peopleOweUsPkr: string;
  openLoanCount: number;
  currentCashPkr: string | null;
}

export function LoanSummary({
  peopleOweUsPkr,
  openLoanCount,
  currentCashPkr,
}: LoanSummaryProps): ReactElement {
  return (
    <section className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-3xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-500">People owe us</p>
        <p className="mt-2 text-2xl font-semibold text-slate-950">
          {formatPkr(peopleOweUsPkr as PkrNonnegativeString, "en")}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {openLoanCount} open loan{openLoanCount === 1 ? "" : "s"}
        </p>
      </div>
      <div className="rounded-3xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-500">Cash in the pool</p>
        <p className="mt-2 text-2xl font-semibold text-slate-950">
          {currentCashPkr
            ? formatPkr(currentCashPkr as PkrNonnegativeString, "en")
            : "—"}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Available for new loan issues
        </p>
      </div>
    </section>
  );
}
