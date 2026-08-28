import Link from "next/link";
import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { LoanRow } from "@/lib/data/reads/loans";
import type { PkrNonnegativeString } from "@/types/domain";

interface LoanListProps {
  locale: string;
  loans: LoanRow[];
}

export function LoanList({ locale, loans }: LoanListProps): ReactElement {
  if (loans.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
        No loans yet. Issue a loan when cash is available.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white">
      {loans.map((loan) => (
        <li key={loan.id}>
          <Link
            href={`/${locale}/loans/${loan.id}`}
            className="flex items-start justify-between gap-3 px-4 py-4 hover:bg-slate-50"
          >
            <div>
              <p className="font-semibold text-slate-950">
                {loan.loanNumber} · {loan.borrowerName}
              </p>
              <p className="mt-1 text-sm capitalize text-slate-600">
                {loan.status} · disbursed {loan.disbursedOn}
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold text-slate-950">
                {formatPkr(loan.outstandingPkr as PkrNonnegativeString, "en")}
              </p>
              <p className="text-slate-500">outstanding</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
