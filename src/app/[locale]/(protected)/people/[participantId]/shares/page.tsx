import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { SharePositionForm } from "@/components/shares/SharePositionForm";
import { SharePositionList } from "@/components/shares/SharePositionList";
import {
  SetupErrorPanel,
  SetupPageShell,
  SetupReadOnlyNotice,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import {
  getGroupSetup,
  getParticipantDetail,
  getParticipants,
  getSharePositionsForParticipant,
} from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { UUID } from "@/types/domain";

interface SharesPageProps {
  params: Promise<{ locale: string; participantId: string }>;
}

export default async function SharesPage({
  params,
}: SharesPageProps): Promise<ReactElement> {
  const { locale: localeParam, participantId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Shares could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Shares could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const [group, participant, positions, participants] = await Promise.all([
    getGroupSetup(membership.groupId),
    getParticipantDetail(membership.groupId, participantId as UUID),
    getSharePositionsForParticipant(membership.groupId, participantId as UUID),
    getParticipants(membership.groupId),
  ]);

  if (!participant) {
    notFound();
  }

  if (!group) {
    return (
      <SetupErrorPanel
        title="Shares could not be loaded"
        description="Group configuration is unavailable."
      />
    );
  }

  return (
    <SetupPageShell
      locale={locale}
      title={`Shares — ${participant.displayName}`}
      description={`Manage share positions for ${participant.participantNumber}.`}
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link href={`/${locale}/people`} className="hover:underline">
            People
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link
            href={`/${locale}/people/${participant.id}`}
            className="hover:underline"
          >
            {participant.displayName}
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Shares
        </p>
      }
    >
      {membership.membershipRole === "operator" ? <SetupReadOnlyNotice /> : null}

      <section aria-labelledby="positions-heading" className="space-y-4">
        <h2 id="positions-heading" className="text-lg font-semibold text-slate-950">
          Share positions
        </h2>
        <SharePositionList
          groupId={membership.groupId}
          participantId={participant.id}
          positions={positions}
          participants={participants}
          enrolledFromCycleNo={participant.enrolledFromCycleNo}
          maxCycleCount={group.cycleCount}
          role={membership.membershipRole}
        />
      </section>

      {membership.membershipRole === "admin" ? (
        <section
          className="rounded-3xl border border-slate-200 bg-white p-6"
          aria-labelledby="add-position-heading"
        >
          <h2
            id="add-position-heading"
            className="text-lg font-semibold text-slate-950"
          >
            Add share position
          </h2>
          <div className="mt-4">
            <SharePositionForm
              groupId={membership.groupId}
              participantId={participant.id}
              enrolledFromCycleNo={participant.enrolledFromCycleNo}
              maxCycleCount={group.cycleCount}
              role={membership.membershipRole}
            />
          </div>
        </section>
      ) : null}
    </SetupPageShell>
  );
}
