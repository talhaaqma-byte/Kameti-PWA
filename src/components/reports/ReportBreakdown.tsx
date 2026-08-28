import Link from "next/link";
import type { ReactElement } from "react";
import { ledgerKindLabel } from "@/lib/data/reads/ledger";
import type { PeriodReportCategory } from "@/lib/data/reads/report";
import { formatPkr } from "@/lib/money/pkr";
import type {
  BusinessDate,
  PkrNonnegativeString,
  SupportedLocale,
} from "@/types/domain";

interface ReportBreakdownProps {
  locale: string;
  title: string;
  totalPkr: string;
  categories: PeriodReportCategory[];
  fromDate: BusinessDate;
  toDate: BusinessDate;
}

export function ReportBreakdown({
  locale,
  title,
  totalPkr,
  categories,
  fromDate,
  toDate,
}: ReportBreakdownProps): ReactElement {
  const moneyLocale = (locale === "ur" ? "ur" : "en") as SupportedLocale;
  const params = new URLSearchParams({ from: fromDate, to: toDate });

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold text-slate-950">{title}</h3>
        <p className="shrink-0 text-sm font-semibold text-slate-900">
          {formatPkr(totalPkr as PkrNonnegativeString, moneyLocale)}
        </p>
      </div>
      {categories.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          No {title.toLowerCase()} movements in this range.
        </p>
      ) : (
        <ul className="space-y-2">
          {categories.map((category) => (
            <li key={`${category.direction}-${category.kind}`}>
              <Link
                href={`/${locale}/more/ledger?${params.toString()}`}
                className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 hover:border-emerald-300"
              >
                <span className="text-sm font-medium text-slate-800">
                  {ledgerKindLabel(category.kind)}
                  <span className="ms-2 text-slate-500">
                    ({category.entryCount})
                  </span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-slate-900">
                  {formatPkr(
                    category.amountPkr as PkrNonnegativeString,
                    moneyLocale,
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
