import Link from "next/link";
import type { ReactElement } from "react";
import { FinancialReportView } from "@/components/reports/FinancialReportView";
import { ReportDateRangeForm } from "@/components/reports/ReportDateRangeForm";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { karachiToday, parseBusinessDate } from "@/lib/dates/business-date";
import { getPeriodReport } from "@/lib/data/reads/report";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { BusinessDate } from "@/types/domain";

interface ReportsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}

function daysBefore(date: BusinessDate, days: number): BusinessDate {
  const [year, month, day] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() - days);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}` as BusinessDate;
}

function parseFilterDate(
  value: string | undefined,
  fallback: BusinessDate,
): BusinessDate {
  if (!value) {
    return fallback;
  }
  try {
    return parseBusinessDate(value);
  } catch {
    return fallback;
  }
}

export default async function ReportsPage({
  params,
  searchParams,
}: ReportsPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const filters = await searchParams;
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Reports could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Reports could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const toDefault = karachiToday();
  const fromDefault = daysBefore(toDefault, 29);
  let fromDate = parseFilterDate(filters.from, fromDefault);
  let toDate = parseFilterDate(filters.to, toDefault);
  if (fromDate > toDate) {
    fromDate = fromDefault;
    toDate = toDefault;
  }

  const groupActive = membership.groupStatus === "active";
  let report = null;
  let loadError: string | null = null;

  if (groupActive) {
    try {
      report = await getPeriodReport(membership.groupId, fromDate, toDate);
    } catch (error: unknown) {
      console.error("Reports page failed to load period report.", error);
      loadError = "Period report could not be loaded. Please try again.";
    }
  }

  return (
    <SetupPageShell
      locale={locale}
      title="Reports"
      description="Date-range cash movement, as-of stocks, and reconciliation status from the immutable ledger."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link href={`/${locale}/more`} className="hover:underline">
            More
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Reports
        </p>
      }
    >
      {!groupActive ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Reports unlock after cutover activation.
        </p>
      ) : (
        <div className="space-y-6">
          <ReportDateRangeForm
            locale={locale}
            fromDate={fromDate}
            toDate={toDate}
          />
          {loadError ? (
            <p
              className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
              role="alert"
            >
              {loadError}
            </p>
          ) : null}
          {report ? (
            <FinancialReportView locale={locale} report={report} />
          ) : null}
        </div>
      )}
    </SetupPageShell>
  );
}
