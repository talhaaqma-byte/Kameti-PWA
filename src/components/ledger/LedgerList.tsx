import Link from "next/link";
import type { ReactElement } from "react";
import {
  ledgerKindLabel,
  type LedgerListItem,
} from "@/lib/data/reads/ledger";
import { formatPkr } from "@/lib/money/pkr";
import type { BusinessDate, PkrNonnegativeString } from "@/types/domain";

interface LedgerListProps {
  locale: string;
  fromDate: BusinessDate;
  toDate: BusinessDate;
  entries: LedgerListItem[];
  currentCashPkr: string | null;
}

export function LedgerList({
  locale,
  fromDate,
  toDate,
  entries,
  currentCashPkr,
}: LedgerListProps): ReactElement {
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">Filters</h2>
        <p className="mt-1 text-sm text-slate-600">
          Date filters change which rows appear. Group cash is always current
          ledger cash, not a filtered total.
        </p>
        <form method="get" className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">From</span>
            <input
              type="date"
              name="from"
              defaultValue={fromDate}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">To</span>
            <input
              type="date"
              name="to"
              defaultValue={toDate}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white"
            >
              Apply
            </button>
          </div>
        </form>
        {currentCashPkr !== null ? (
          <p className="mt-4 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700">
            Current group cash:{" "}
            {formatPkr(currentCashPkr as PkrNonnegativeString, "en")}
          </p>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-950">Entries</h2>
        {entries.length === 0 ? (
          <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No ledger entries in this date range.
          </p>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.entryId}>
                <Link
                  href={`/${locale}/more/ledger/${entry.entryId}`}
                  className="block rounded-3xl border border-slate-200 bg-white p-4 transition hover:border-emerald-300"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-950">
                        {ledgerKindLabel(entry.kind)}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        {entry.transactionDate} · {entry.description}
                      </p>
                    </div>
                    <p
                      className={`shrink-0 text-sm font-semibold ${
                        entry.direction === "in"
                          ? "text-emerald-800"
                          : "text-slate-900"
                      }`}
                    >
                      {entry.direction === "in" ? "+" : "−"}
                      {formatPkr(
                        entry.amountPkr as PkrNonnegativeString,
                        "en",
                      )}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
