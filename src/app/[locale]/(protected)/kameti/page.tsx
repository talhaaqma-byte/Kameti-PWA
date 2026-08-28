import Link from "next/link";
import type { ReactElement } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import {
  SetupErrorPanel,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { listAwardsForGroup } from "@/lib/data/reads/awards";
import { getCycles } from "@/lib/data/reads/setup";
import { formatBusinessDate } from "@/lib/dates/business-date";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface KametiHubPageProps {
  params: Promise<{ locale: string }>;
}

export default async function KametiHubPage({
  params,
}: KametiHubPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Kameti could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Kameti could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;

  let cycles: Awaited<ReturnType<typeof getCycles>> = [];
  let awards: Awaited<ReturnType<typeof listAwardsForGroup>> = [];
  let loadError = false;

  try {
    [cycles, awards] = await Promise.all([
      getCycles(membership.groupId),
      listAwardsForGroup(membership.groupId),
    ]);
  } catch (error: unknown) {
    console.error("Kameti hub load failed.", error);
    loadError = true;
  }

  if (loadError) {
    return (
      <SetupErrorPanel
        title="Kameti could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  const collectionCycles = cycles.filter(
    (cycle) => cycle.status === "active" || cycle.status === "closed",
  );

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6 sm:py-8">
      <PageHeader
        title="Kameti"
        description="Cycles, collection progress, winners, and awards."
        breadcrumb={
          <p className="text-sm font-medium text-emerald-800">
            <Link href={`/${locale}/home`} className="hover:underline">
              Home
            </Link>
            <span className="mx-2 text-slate-400">/</span>
            Kameti
          </p>
        }
      />

      <section className="space-y-3" aria-labelledby="kameti-nav-heading">
        <h2 id="kameti-nav-heading" className="text-lg font-semibold text-slate-950">
          Destinations
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href={`/${locale}/kameti/cycles`}
            className="flex min-h-11 items-center justify-between rounded-3xl border border-slate-200 bg-white px-5 py-4 font-semibold text-slate-950 hover:border-emerald-300"
          >
            Cycles
            <span className="text-emerald-800" aria-hidden>
              →
            </span>
          </Link>
          <Link
            href={`/${locale}/kameti/awards`}
            className="flex min-h-11 items-center justify-between rounded-3xl border border-slate-200 bg-white px-5 py-4 font-semibold text-slate-950 hover:border-emerald-300"
          >
            Awards
            <span className="text-emerald-800" aria-hidden>
              →
            </span>
          </Link>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="collection-heading">
        <h2 id="collection-heading" className="text-lg font-semibold text-slate-950">
          Collection
        </h2>
        {collectionCycles.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="font-medium text-slate-900">No collectible cycles yet</p>
            <p className="mt-2 text-sm text-slate-600">
              Activate a cycle to track collection progress.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {collectionCycles.map((cycle) => (
              <li key={cycle.id}>
                <Link
                  href={`/${locale}/kameti/cycles/${cycle.id}/collection`}
                  className="flex min-h-11 items-center justify-between rounded-3xl border border-slate-200 bg-white px-5 py-4 hover:border-emerald-300"
                >
                  <div>
                    <p className="font-semibold text-slate-950">
                      Cycle {cycle.cycleNo}
                    </p>
                    <p className="text-sm text-slate-600">
                      {formatBusinessDate(cycle.startDate, locale)} –{" "}
                      {formatBusinessDate(cycle.endDate, locale)} · {cycle.status}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-emerald-800">
                    Collection →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="awards-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="awards-heading" className="text-lg font-semibold text-slate-950">
            Awards
          </h2>
          <Link
            href={`/${locale}/kameti/awards`}
            className="text-sm font-semibold text-emerald-800 hover:underline"
          >
            View all
          </Link>
        </div>
        {awards.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="font-medium text-slate-900">No awards yet</p>
            <p className="mt-2 text-sm text-slate-600">
              Confirm winners on a cycle; the award opens after confirmation.
            </p>
            {cycles.length > 0 ? (
              <ul className="mt-4 space-y-2 text-start">
                {cycles.slice(0, 5).map((cycle) => (
                  <li key={cycle.id}>
                    <Link
                      href={`/${locale}/kameti/cycles/${cycle.id}/winner`}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 hover:underline"
                    >
                      Cycle {cycle.cycleNo} winners →
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <ul className="space-y-3">
            {awards.slice(0, 5).map((award) => (
              <li key={award.id}>
                <Link
                  href={`/${locale}/kameti/awards/${award.id}`}
                  className="flex min-h-11 items-center justify-between rounded-3xl border border-slate-200 bg-white px-5 py-4 hover:border-emerald-300"
                >
                  <div>
                    <p className="font-semibold text-slate-950">
                      Cycle {award.cycleNo} award
                    </p>
                    <p className="text-sm text-slate-600">
                      Confirmed {formatBusinessDate(award.confirmedOn, locale)} ·{" "}
                      {award.status}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-emerald-800">
                    Open →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
