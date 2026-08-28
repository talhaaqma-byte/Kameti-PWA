import Link from "next/link";
import type { ReactElement } from "react";
import { WinnerConfirmForm } from "@/components/kameti/WinnerConfirmForm";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import {
  getAwardForCycle,
  getUnawardedPositions,
} from "@/lib/data/reads/awards";
import { getCycles, getGroupSetup } from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { UUID } from "@/types/domain";

interface WinnerPageProps {
  params: Promise<{ locale: string; cycleId: string }>;
}

export default async function WinnerPage({
  params,
}: WinnerPageProps): Promise<ReactElement> {
  const { locale: localeParam, cycleId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Winner page could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Winner page could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const [group, cycles, positions, existingAward] = await Promise.all([
    getGroupSetup(membership.groupId),
    getCycles(membership.groupId),
    getUnawardedPositions(membership.groupId),
    getAwardForCycle(membership.groupId, cycleId as UUID),
  ]);

  const cycle = cycles.find((row) => row.id === cycleId);
  if (!group || !cycle) {
    return (
      <SetupErrorPanel
        title="Cycle not found"
        description="This cycle may not exist in your group."
      />
    );
  }

  return (
    <SetupPageShell
      locale={locale}
      title={`Cycle ${cycle.cycleNo} winners`}
      description="Confirm physical winning positions. Beneficiaries are derived from ownership history."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link href={`/${locale}/kameti/cycles`} className="hover:underline">
            Cycles
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Winners
        </p>
      }
    >
      {membership.groupStatus !== "active" ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Awards unlock after cutover activation.
        </p>
      ) : (
        <WinnerConfirmForm
          groupId={membership.groupId}
          cycleId={cycle.id}
          cycleNo={cycle.cycleNo}
          fullShareDailyPkr={group.fullShareDailyPkr}
          positions={positions}
          enabled={membership.membershipRole === "admin"}
          existingAwardId={existingAward?.id ?? null}
          locale={locale}
        />
      )}
    </SetupPageShell>
  );
}
