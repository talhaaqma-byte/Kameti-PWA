import Link from "next/link";
import type { ReactElement } from "react";
import type { LedgerEntryDetail } from "@/lib/data/reads/ledger";
import { ledgerKindLabel } from "@/lib/data/reads/ledger";
import { LedgerChain } from "@/components/ledger/LedgerChain";
import { formatAuditTimestamp } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import type { PkrNonnegativeString } from "@/types/domain";

interface LedgerDetailProps {
  locale: string;
  entry: LedgerEntryDetail;
}

export function LedgerDetail({
  locale,
  entry,
}: LedgerDetailProps): ReactElement {
  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">
            {ledgerKindLabel(entry.kind)}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Immutable ledger entry · #{entry.entryNo}
          </p>
        </div>
        <p
          className={`text-base font-semibold ${
            entry.direction === "in" ? "text-emerald-800" : "text-slate-900"
          }`}
        >
          {entry.direction === "in" ? "Money in" : "Money out"}{" "}
          {formatPkr(entry.amountPkr as PkrNonnegativeString, "en")}
        </p>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium text-slate-500">Date</dt>
          <dd className="mt-1 text-slate-950">{entry.transactionDate}</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-500">Posted</dt>
          <dd className="mt-1 text-slate-950">
            {formatAuditTimestamp(entry.createdAt, "en")}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="font-medium text-slate-500">Description</dt>
          <dd className="mt-1 text-slate-950">{entry.description}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="font-medium text-slate-500">Entry ID</dt>
          <dd className="mt-1 break-all font-mono text-xs text-slate-700">
            {entry.entryId}
          </dd>
        </div>
      </dl>

      {entry.isReversed ? (
        <p
          className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900"
          role="status"
        >
          This entry has been reversed
          {entry.reversalReason ? `: ${entry.reversalReason}` : "."}
        </p>
      ) : null}

      {entry.isReversalEntry ? (
        <p
          className="rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700"
          role="status"
        >
          This is a reversal entry. It cannot be reversed again.
        </p>
      ) : null}

      <LedgerChain locale={locale} entry={entry} />

      {(entry.contributionId ||
        entry.loanId ||
        entry.loanRepaymentId ||
        entry.payoutId ||
        entry.otherTransactionId) && (
        <div className="text-sm text-slate-600">
          <p className="font-medium text-slate-500">Source links</p>
          <ul className="mt-2 space-y-1">
            {entry.loanId ? (
              <li>
                <Link
                  href={`/${locale}/loans/${entry.loanId}`}
                  className="text-emerald-800 hover:underline"
                >
                  Loan record
                </Link>
              </li>
            ) : null}
            {entry.otherTransactionId ? (
              <li>
                <Link
                  href={`/${locale}/more/other-money`}
                  className="text-emerald-800 hover:underline"
                >
                  Other money
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      )}
    </section>
  );
}
