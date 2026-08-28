import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { SetupErrorPanel } from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import {
  getParticipantProgress,
  type ParticipantProgressReadModel,
} from "@/lib/data/reads/progress";
import { getParticipantDetail } from "@/lib/data/reads/setup";
import { karachiToday } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

interface ParticipantDetailPageProps {
  params: Promise<{ locale: string; participantId: string }>;
}

export default async function ParticipantDetailPage({
  params,
}: ParticipantDetailPageProps): Promise<ReactElement> {
  const { locale: localeParam, participantId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Participant could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Participant could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const participantUuid = participantId as UUID;
  const asOfDate = karachiToday();

  let participant: Awaited<ReturnType<typeof getParticipantDetail>> = null;

  try {
    participant = await getParticipantDetail(
      membership.groupId,
      participantUuid,
    );
  } catch (error: unknown) {
    console.error("Participant detail lookup failed.", error);
    return (
      <SetupErrorPanel
        title="Participant could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (!participant) {
    notFound();
  }

  let progress: ParticipantProgressReadModel | null = null;
  try {
    progress = await getParticipantProgress(
      membership.groupId,
      participantUuid,
      asOfDate,
    );
  } catch (error: unknown) {
    console.error("Participant progress page load failed.", error);
    return (
      <SetupErrorPanel
        title="Participant could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:py-8">
      <PageHeader
        title={participant.displayName}
        description={`${participant.participantNumber} · enrolled from cycle ${participant.enrolledFromCycleNo}`}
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
            {participant.displayName}
          </p>
        }
        actions={
          <Link
            href={`/${locale}/people/${participant.id}/shares`}
            className="inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white"
          >
            Shares
          </Link>
        }
      />

      <section
        className="grid gap-3 sm:grid-cols-3"
        aria-label="Participant totals"
      >
        <div className="rounded-3xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Obligation
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatPkr(
              progress.totalObligationPkr as PkrNonnegativeString,
              locale,
            )}
          </p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Allocated
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatPkr(
              progress.totalAllocatedPkr as PkrNonnegativeString,
              locale,
            )}
          </p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Unpaid
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatPkr(progress.totalUnpaidPkr as PkrNonnegativeString, locale)}
          </p>
        </div>
      </section>

      <p className="text-sm text-slate-600">As of {progress.asOfDate}</p>

      <section className="space-y-3" aria-labelledby="progress-heading">
        <h2 id="progress-heading" className="text-lg font-semibold text-slate-950">
          Progress by cycle
        </h2>
        {progress.rows.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="font-medium text-slate-900">No cycle progress yet</p>
            <p className="mt-2 text-sm text-slate-600">
              Progress appears after share positions are active in cycles.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {progress.rows.map((row) => (
              <li
                key={row.snapshotId}
                className="rounded-3xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-950">
                      Cycle {row.cycleNo} · {row.positionCode}
                    </p>
                    <p className="text-sm text-slate-600">{row.state}</p>
                  </div>
                  <Link
                    href={`/${locale}/kameti/cycles/${row.cycleId}/collection`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 hover:underline"
                  >
                    Collection →
                  </Link>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-500">Obligation</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPkr(
                        row.obligationPkr as PkrNonnegativeString,
                        locale,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Allocated</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPkr(
                        row.allocatedPkr as PkrNonnegativeString,
                        locale,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Unpaid</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPkr(row.unpaidPkr as PkrNonnegativeString, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Behind / ahead</dt>
                    <dd className="font-medium text-slate-900">
                      {formatPkr(row.behindPkr as PkrNonnegativeString, locale)}{" "}
                      /{" "}
                      {formatPkr(row.aheadPkr as PkrNonnegativeString, locale)}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
