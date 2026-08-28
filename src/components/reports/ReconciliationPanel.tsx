"use client";

import { useRouter } from "next/navigation";
import {
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import {
  isExactlyReconciled,
  verifyAccountingEquation,
} from "@/lib/domain/reconciliation";
import type { ReconciliationReadModel } from "@/lib/data/reads/report";
import { formatPkr } from "@/lib/money/pkr";
import type {
  BusinessDate,
  PkrNonnegativeString,
  SupportedLocale,
} from "@/types/domain";

interface ReconciliationPanelProps {
  locale: string;
  asOfDate: BusinessDate;
  reconciliation: ReconciliationReadModel | null;
  loadError?: string | null;
}

export function ReconciliationPanel({
  locale,
  asOfDate,
  reconciliation,
  loadError = null,
}: ReconciliationPanelProps): ReactElement {
  const router = useRouter();
  const [asOf, setAsOf] = useState(asOfDate);
  const moneyLocale = (locale === "ur" ? "ur" : "en") as SupportedLocale;

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const params = new URLSearchParams({ asOf });
    router.push(`/${locale}/more/reconciliation?${params.toString()}`);
  }

  const equationOk =
    reconciliation !== null &&
    verifyAccountingEquation(
      reconciliation.incomingPkr as PkrNonnegativeString,
      reconciliation.outgoingPkr as PkrNonnegativeString,
      reconciliation.cashPkr as PkrNonnegativeString,
    );

  const differenceOk =
    reconciliation !== null &&
    isExactlyReconciled(
      reconciliation.equationDifferencePkr as PkrNonnegativeString,
    );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">As-of date</h2>
        <p className="mt-1 text-sm text-slate-600">
          Reconciliation uses the immutable ledger through the selected Karachi
          business date.
        </p>
        <form
          onSubmit={handleSubmit}
          className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]"
          noValidate
        >
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-slate-800">As of</span>
            <input
              type="date"
              name="asOf"
              value={asOf}
              onChange={(event) => setAsOf(event.target.value as BusinessDate)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
              required
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800 sm:w-auto"
            >
              Apply
            </button>
          </div>
        </form>
      </section>

      {loadError ? (
        <p
          className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
          role="alert"
        >
          {loadError}
        </p>
      ) : null}

      {reconciliation ? (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-950">
              Ledger equation
            </h2>
            <p className="text-sm text-slate-600">
              Incoming − outgoing must equal cash. Exact PKR 0 only — no
              tolerance.
            </p>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <dt className="text-sm text-slate-600">Incoming</dt>
                <dd className="mt-1 text-base font-semibold text-slate-950">
                  {formatPkr(
                    reconciliation.incomingPkr as PkrNonnegativeString,
                    moneyLocale,
                  )}
                </dd>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <dt className="text-sm text-slate-600">Outgoing</dt>
                <dd className="mt-1 text-base font-semibold text-slate-950">
                  {formatPkr(
                    reconciliation.outgoingPkr as PkrNonnegativeString,
                    moneyLocale,
                  )}
                </dd>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-3">
                <dt className="text-sm text-slate-600">Cash</dt>
                <dd className="mt-1 text-base font-semibold text-slate-950">
                  {formatPkr(
                    reconciliation.cashPkr as PkrNonnegativeString,
                    moneyLocale,
                  )}
                </dd>
              </div>
            </dl>
            <p
              className={
                equationOk
                  ? "text-sm font-medium text-emerald-800"
                  : "text-sm font-medium text-red-800"
              }
            >
              {equationOk
                ? "incoming − outgoing = cash"
                : "incoming − outgoing does not equal cash"}
            </p>
          </section>

          <section
            className={
              differenceOk
                ? "rounded-3xl border border-emerald-200 bg-emerald-50 p-6"
                : "rounded-3xl border-2 border-red-500 bg-red-50 p-6"
            }
            role={differenceOk ? undefined : "alert"}
            aria-live={differenceOk ? undefined : "assertive"}
          >
            <h2
              className={
                differenceOk
                  ? "text-lg font-semibold text-emerald-950"
                  : "text-lg font-semibold text-red-900"
              }
            >
              Equation difference
            </h2>
            <p
              className={
                differenceOk
                  ? "mt-2 text-sm text-emerald-900"
                  : "mt-2 text-sm font-medium text-red-800"
              }
            >
              {differenceOk
                ? "Reconciled exactly."
                : "Mismatch detected. This value is calculated and cannot be edited."}
            </p>
            <p
              className={
                differenceOk
                  ? "mt-3 text-2xl font-semibold text-emerald-950"
                  : "mt-3 text-2xl font-semibold text-red-900"
              }
            >
              {formatPkr(
                reconciliation.equationDifferencePkr as PkrNonnegativeString,
                moneyLocale,
              )}
            </p>
          </section>

          {reconciliation.declaredCutoverCashPkr !== null ? (
            <section className="rounded-3xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-semibold text-slate-950">
                Declared cutover cash
              </h2>
              <p className="mt-2 text-base font-semibold text-slate-950">
                {formatPkr(
                  reconciliation.declaredCutoverCashPkr as PkrNonnegativeString,
                  moneyLocale,
                )}
              </p>
            </section>
          ) : null}

          <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-lg font-semibold text-slate-950">
              Integrity checks
            </h2>
            <ul className="space-y-2 text-sm">
              <li className="flex min-h-11 items-center justify-between rounded-2xl border border-slate-200 px-4 py-3">
                <span className="text-slate-700">Orphan ledger entries</span>
                <span className="font-semibold text-slate-950">
                  {reconciliation.orphanLedgerEntryCount}
                </span>
              </li>
              <li className="flex min-h-11 items-center justify-between rounded-2xl border border-slate-200 px-4 py-3">
                <span className="text-slate-700">Ledger source mismatches</span>
                <span className="font-semibold text-slate-950">
                  {reconciliation.ledgerSourceMismatchCount}
                </span>
              </li>
              <li className="flex min-h-11 items-center justify-between rounded-2xl border border-slate-200 px-4 py-3">
                <span className="text-slate-700">Orphan domain rows</span>
                <span className="font-semibold text-slate-950">
                  {reconciliation.orphanDomainRowCount}
                </span>
              </li>
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
