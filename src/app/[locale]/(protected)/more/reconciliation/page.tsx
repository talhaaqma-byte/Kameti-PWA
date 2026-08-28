import Link from "next/link";
import type { ReactElement } from "react";
import { ReconciliationPanel } from "@/components/reports/ReconciliationPanel";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { karachiToday, parseBusinessDate } from "@/lib/dates/business-date";
import { getReconciliation } from "@/lib/data/reads/report";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { BusinessDate } from "@/types/domain";

interface ReconciliationPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ asOf?: string }>;
}

function parseAsOfDate(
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

export default async function ReconciliationPage({
  params,
  searchParams,
}: ReconciliationPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const filters = await searchParams;
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Reconciliation could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Reconciliation could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const asOfDate = parseAsOfDate(filters.asOf, karachiToday());
  const groupActive = membership.groupStatus === "active";

  let reconciliation = null;
  let loadError: string | null = null;

  if (groupActive) {
    try {
      reconciliation = await getReconciliation(membership.groupId, asOfDate);
    } catch (error: unknown) {
      console.error("Reconciliation page failed to load.", error);
      loadError = "Reconciliation could not be loaded. Please try again.";
    }
  }

  return (
    <SetupPageShell
      locale={locale}
      title="Reconciliation"
      description="Exact ledger equation through an as-of Karachi date. Difference is calculated and never editable."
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
          Reconciliation
        </p>
      }
    >
      {!groupActive ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Reconciliation unlocks after cutover activation.
        </p>
      ) : (
        <ReconciliationPanel
          locale={locale}
          asOfDate={asOfDate}
          reconciliation={reconciliation}
          loadError={loadError}
        />
      )}
    </SetupPageShell>
  );
}
