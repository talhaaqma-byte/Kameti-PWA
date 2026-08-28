import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { LoanRepaymentRow } from "@/lib/data/reads/loans";
import type { BusinessDate, PkrNonnegativeString } from "@/types/domain";

interface LoanTimelineProps {
  principalPkr: string;
  disbursedOn: BusinessDate;
  repayments: LoanRepaymentRow[];
}

export function LoanTimeline({
  principalPkr,
  disbursedOn,
  repayments,
}: LoanTimelineProps): ReactElement {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6">
      <h3 className="text-base font-semibold text-slate-950">History</h3>
      <ol className="mt-4 space-y-3 text-sm">
        <li className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <p className="font-medium text-slate-950">Disbursement</p>
            <p className="text-slate-500">{disbursedOn}</p>
          </div>
          <p className="font-semibold text-red-700">
            −{formatPkr(principalPkr as PkrNonnegativeString, "en")}
          </p>
        </li>
        {repayments.length === 0 ? (
          <li className="text-slate-600">No repayments recorded yet.</li>
        ) : (
          repayments.map((repayment) => (
            <li
              key={repayment.id}
              className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"
            >
              <div>
                <p className="font-medium text-slate-950">Repayment</p>
                <p className="text-slate-500">
                  {repayment.transactionDate}
                  {repayment.reference ? ` · ${repayment.reference}` : ""}
                </p>
              </div>
              <p className="font-semibold text-emerald-700">
                +{formatPkr(repayment.amountPkr as PkrNonnegativeString, "en")}
              </p>
            </li>
          ))
        )}
      </ol>
    </section>
  );
}
