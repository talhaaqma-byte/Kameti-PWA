"use client";

import { useRouter } from "next/navigation";
import {
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import type { BusinessDate } from "@/types/domain";

interface ReportDateRangeFormProps {
  locale: string;
  fromDate: BusinessDate;
  toDate: BusinessDate;
  basePath?: string;
}

export function ReportDateRangeForm({
  locale,
  fromDate,
  toDate,
  basePath = "more/reports",
}: ReportDateRangeFormProps): ReactElement {
  const router = useRouter();
  const [from, setFrom] = useState(fromDate);
  const [to, setTo] = useState(toDate);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (from > to) {
      setError("Start date must be on or before end date.");
      return;
    }
    setError(null);
    const params = new URLSearchParams({ from, to });
    router.push(`/${locale}/${basePath}?${params.toString()}`);
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">Date range</h2>
      <p className="mt-1 text-sm text-slate-600">
        Choose inclusive Karachi business dates. Totals drill into the ledger
        for the same range.
      </p>
      <form
        onSubmit={handleSubmit}
        className="mt-4 grid gap-4 sm:grid-cols-3"
        noValidate
      >
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">From</span>
          <input
            type="date"
            name="from"
            value={from}
            onChange={(event) => setFrom(event.target.value as BusinessDate)}
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-slate-800">To</span>
          <input
            type="date"
            name="to"
            value={to}
            onChange={(event) => setTo(event.target.value as BusinessDate)}
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            required
          />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800"
          >
            Apply
          </button>
        </div>
      </form>
      {error ? (
        <p className="mt-3 text-sm font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
