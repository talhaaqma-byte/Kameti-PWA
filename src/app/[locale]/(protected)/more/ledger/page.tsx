import Link from "next/link";
import type { ReactElement } from "react";
import { LedgerList } from "@/components/ledger/LedgerList";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { karachiToday, parseBusinessDate } from "@/lib/dates/business-date";
import { getCurrentCash } from "@/lib/data/reads/home";
import { getLedgerPage } from "@/lib/data/reads/ledger";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { BusinessDate } from "@/types/domain";

interface LedgerPageProps {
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

export default async function LedgerPage({
  params,
  searchParams,
}: LedgerPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const filters = await searchParams;
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Ledger could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Ledger could not be loaded"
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
  const [ledger, cash] = await Promise.all([
    getLedgerPage(membership.groupId, fromDate, toDate),
    groupActive
      ? getCurrentCash(membership.groupId)
      : Promise.resolve(null),
  ]);

  return (
    <SetupPageShell
      locale={locale}
      title="Ledger"
      description="Immutable cash history. Filters change the list only — group cash stays current ledger cash."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Ledger
        </p>
      }
    >
      {!groupActive ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Ledger browsing unlocks after cutover activation.
        </p>
      ) : (
        <LedgerList
          locale={locale}
          fromDate={fromDate}
          toDate={toDate}
          entries={ledger.entries}
          currentCashPkr={cash?.cashPkr ?? null}
        />
      )}
    </SetupPageShell>
  );
}
