import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { SetupErrorPanel } from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import {
  getCycleCollection,
  type CycleCollectionReadModel,
} from "@/lib/data/reads/progress";
import { getCycles, getParticipants } from "@/lib/data/reads/setup";
import { formatPkr } from "@/lib/money/pkr";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { PkrNonnegativeString, UUID } from "@/types/domain";

interface CollectionPageProps {
  params: Promise<{ locale: string; cycleId: string }>;
}

function statusTone(behindPkr: string, aheadPkr: string): string {
  if (BigInt(behindPkr) > 0n) {
    return "Behind";
  }
  if (BigInt(aheadPkr) > 0n) {
    return "Ahead";
  }
  return "On track";
}

export default async function CycleCollectionPage({
  params,
}: CollectionPageProps): Promise<ReactElement> {
  const { locale: localeParam, cycleId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Collection could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Collection could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const cycleUuid = cycleId as UUID;

  let cycles: Awaited<ReturnType<typeof getCycles>> = [];
  let participants: Awaited<ReturnType<typeof getParticipants>> = [];

  try {
    [cycles, participants] = await Promise.all([
      getCycles(membership.groupId),
      getParticipants(membership.groupId),
    ]);
  } catch (error: unknown) {
    console.error("Cycle collection page preload failed.", error);
    return (
      <SetupErrorPanel
        title="Collection could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  const cycle = cycles.find((row) => row.id === cycleUuid);
  if (!cycle) {
    notFound();
  }

  let collection: CycleCollectionReadModel | null = null;
  try {
    collection = await getCycleCollection(membership.groupId, cycleUuid);
  } catch (error: unknown) {
    console.error("Cycle collection page load failed.", error);
    return (
      <SetupErrorPanel
        title="Collection could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  const nameById = new Map<string, string>(
    participants.map((participant) => [
      participant.id,
      participant.displayName,
    ]),
  );

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:py-8">
      <PageHeader
        title={`Collection — Cycle ${cycle.cycleNo}`}
        description="Obligation vs allocated for each position in this cycle."
        breadcrumb={
          <p className="text-sm font-medium text-emerald-800">
            <Link href={`/${locale}/kameti`} className="hover:underline">
              Kameti
            </Link>
            <span className="mx-2 text-slate-400">/</span>
            <Link href={`/${locale}/kameti/cycles`} className="hover:underline">
              Cycles
            </Link>
            <span className="mx-2 text-slate-400">/</span>
            Collection
          </p>
        }
      />

      <section
        className="grid gap-3 sm:grid-cols-3"
        aria-label="Collection totals"
      >
        <div className="rounded-3xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Obligation
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatPkr(
              collection.expectedTotalPkr as PkrNonnegativeString,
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
              collection.allocatedTotalPkr as PkrNonnegativeString,
              locale,
            )}
          </p>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Unpaid
          </p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatPkr(
              collection.unpaidTotalPkr as PkrNonnegativeString,
              locale,
            )}
          </p>
        </div>
      </section>

      {collection.rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="font-medium text-slate-900">No positions in this cycle</p>
          <p className="mt-2 text-sm text-slate-600">
            Snapshots appear after the cycle is activated.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {collection.rows.map((row) => {
            const tone = statusTone(row.behindPkr, row.aheadPkr);
            return (
              <li
                key={row.snapshotId}
                className="rounded-3xl border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-950">
                      {row.positionCode}
                    </p>
                    <p className="text-sm text-slate-600">
                      {nameById.get(row.participantId) ?? "Participant"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                      tone === "Behind"
                        ? "bg-red-50 text-red-800"
                        : tone === "Ahead"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {tone}
                  </span>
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
                <div className="mt-4">
                  <Link
                    href={`/${locale}/people/${row.participantId}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 hover:underline"
                  >
                    Participant detail →
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
