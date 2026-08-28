import Link from "next/link";
import type { ReactElement } from "react";
import { PayoutForm } from "@/components/forms/PayoutForm";
import { AwardDetailView } from "@/components/kameti/AwardDetail";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getAwardDetail } from "@/lib/data/reads/awards";
import { getCurrentCash } from "@/lib/data/reads/home";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { UUID } from "@/types/domain";

interface AwardDetailPageProps {
  params: Promise<{ locale: string; awardId: string }>;
}

export default async function AwardDetailPage({
  params,
}: AwardDetailPageProps): Promise<ReactElement> {
  const { locale: localeParam, awardId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Award could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Award could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const [award, cash] = await Promise.all([
    getAwardDetail(membership.groupId, awardId as UUID),
    membership.groupStatus === "active"
      ? getCurrentCash(membership.groupId)
      : Promise.resolve(null),
  ]);

  if (!award) {
    return (
      <SetupErrorPanel
        title="Award not found"
        description="This award may not exist in your group."
      />
    );
  }

  const canPayout =
    membership.groupStatus === "active" &&
    (membership.membershipRole === "admin" ||
      membership.membershipRole === "operator");

  return (
    <SetupPageShell
      locale={locale}
      title={`Cycle ${award.cycleNo} award`}
      description="Physical winners, legal beneficiaries, entitlement, and payout installments."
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
          Award
        </p>
      }
    >
      <AwardDetailView award={award} />
      <PayoutForm
        groupId={membership.groupId}
        beneficiaries={award.beneficiaries}
        currentCashPkr={cash?.cashPkr ?? null}
        enabled={canPayout}
      />
    </SetupPageShell>
  );
}
