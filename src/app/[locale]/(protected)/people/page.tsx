import Link from "next/link";
import type { ReactElement } from "react";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getParticipants } from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface PeoplePageProps {
  params: Promise<{ locale: string }>;
}

export default async function PeoplePage({
  params,
}: PeoplePageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="People could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="People could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const participants = await getParticipants(membershipState.membership.groupId);

  return (
    <SetupPageShell
      locale={locale}
      title="People"
      description="Open a participant for progress and share positions."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          People
        </p>
      }
    >
      {participants.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="font-medium text-slate-900">No participants yet</p>
          <p className="mt-2 text-sm text-slate-600">
            Add participants before configuring share positions.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {participants.map((participant) => (
            <li key={participant.id}>
              <div className="rounded-3xl border border-slate-200 bg-white px-5 py-4">
                <Link
                  href={`/${locale}/people/${participant.id}`}
                  className="flex min-h-11 items-center justify-between hover:text-emerald-900"
                >
                  <div>
                    <p className="font-semibold text-slate-950">
                      {participant.displayName}
                    </p>
                    <p className="text-sm text-slate-600">
                      {participant.participantNumber} · enrolled cycle{" "}
                      {participant.enrolledFromCycleNo}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-emerald-800">
                    Detail →
                  </span>
                </Link>
                <Link
                  href={`/${locale}/people/${participant.id}/shares`}
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-slate-700 hover:text-emerald-800"
                >
                  Shares →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SetupPageShell>
  );
}
