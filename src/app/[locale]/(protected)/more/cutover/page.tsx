import Link from "next/link";
import type { ReactElement } from "react";
import { CutoverWizard } from "@/components/cutover/CutoverWizard";
import {
  SetupErrorPanel,
  SetupForbiddenPanel,
  SetupPageShell,
  SetupReadOnlyNotice,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getCutoverPageData } from "@/lib/data/reads/cutover";
import { karachiToday } from "@/lib/dates/business-date";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface CutoverPageProps {
  params: Promise<{ locale: string }>;
}

export default async function CutoverPage({
  params,
}: CutoverPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Cutover could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupForbiddenPanel
        locale={locale}
        title="Cutover unavailable"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;

  if (membership.membershipRole === "operator") {
    return (
      <SetupPageShell
        locale={locale}
        title="Cutover"
        description="Opening position setup is Admin-only."
      >
        <SetupReadOnlyNotice />
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Setup is in progress. An Admin must activate the opening position.
        </p>
      </SetupPageShell>
    );
  }

  if (membership.groupStatus === "active") {
    return (
      <SetupPageShell
        locale={locale}
        title="Cutover"
        description="This group has already been activated."
        breadcrumb={
          <p className="text-sm font-medium text-emerald-800">
            <Link href={`/${locale}/home`} className="hover:underline">
              Home
            </Link>
            <span className="mx-2 text-slate-400">/</span>
            More
            <span className="mx-2 text-slate-400">/</span>
            Cutover
          </p>
        }
      >
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Cutover activation is complete. Opening balances are immutable.
        </p>
      </SetupPageShell>
    );
  }

  const pageData = await getCutoverPageData(membership.groupId);
  if (!pageData) {
    return (
      <SetupErrorPanel
        title="Cutover could not be loaded"
        description="Cutover data is unavailable."
      />
    );
  }

  if (pageData.draft?.status === "activated") {
    return (
      <SetupPageShell
        locale={locale}
        title="Cutover"
        description="Activated cutover summary."
      >
        <dl className="rounded-3xl border border-slate-200 bg-white p-6 text-sm">
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-slate-500">As of</dt>
            <dd className="font-semibold">{pageData.draft.asOfDate}</dd>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-slate-500">Declared cash</dt>
            <dd className="font-semibold">
              PKR {pageData.draft.declaredPhysicalCashPkr}
            </dd>
          </div>
        </dl>
      </SetupPageShell>
    );
  }

  return (
    <SetupPageShell
      locale={locale}
      title="Cutover"
      description="Import legacy balances, validate reconciliation, and activate opening positions once."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          More
          <span className="mx-2 text-slate-400">/</span>
          Cutover
        </p>
      }
    >
      <CutoverWizard
        key={`${pageData.draft?.batchId ?? "new"}-${pageData.draft?.version ?? 0}-${pageData.lines.length}`}
        locale={locale}
        groupId={membership.groupId}
        defaultAsOfDate={karachiToday()}
        initialDraft={pageData.draft}
        initialLines={pageData.lines}
        participants={pageData.participants}
        cycles={pageData.cycles}
        positions={pageData.positions}
      />
    </SetupPageShell>
  );
}
