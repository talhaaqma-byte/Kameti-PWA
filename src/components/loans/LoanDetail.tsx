import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { LoanDetail } from "@/lib/data/reads/loans";
import type { PkrNonnegativeString } from "@/types/domain";
import { LoanTimeline } from "./LoanTimeline";

interface LoanDetailProps {
  loan: LoanDetail;
}

export function LoanDetailView({ loan }: LoanDetailProps): ReactElement {
  return (
    <section className="space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          {loan.loanNumber}
        </h2>
        <p className="mt-1 text-sm text-slate-600">{loan.borrowerName}</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Principal</dt>
            <dd className="font-semibold">
              {formatPkr(loan.principalPkr as PkrNonnegativeString, "en")}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Repaid</dt>
            <dd className="font-semibold">
              {formatPkr(loan.repaidPkr as PkrNonnegativeString, "en")}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Outstanding</dt>
            <dd className="font-semibold text-emerald-800">
              {formatPkr(loan.outstandingPkr as PkrNonnegativeString, "en")}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-sm capitalize text-slate-600">
          Status: {loan.status} · Disbursed {loan.disbursedOn}
        </p>
      </div>
      <LoanTimeline
        principalPkr={loan.principalPkr}
        disbursedOn={loan.disbursedOn}
        repayments={loan.repayments}
      />
    </section>
  );
}
