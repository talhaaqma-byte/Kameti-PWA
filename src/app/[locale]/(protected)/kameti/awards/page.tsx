import Link from "next/link";
import type { ReactElement } from "react";
import { PageHeader } from "@/components/shell/PageHeader";
import { SetupErrorPanel } from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { listAwardsForGroup } from "@/lib/data/reads/awards";
import { formatBusinessDate } from "@/lib/dates/business-date";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface AwardsIndexPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AwardsIndexPage({
  params,
}: AwardsIndexPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Awards could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Awards could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  let awards: Awaited<ReturnType<typeof listAwardsForGroup>> = [];
  try {
    awards = await listAwardsForGroup(membershipState.membership.groupId);
  } catch (error: unknown) {
    console.error("Awards index load failed.", error);
    return (
      <SetupErrorPanel
        title="Awards could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6 sm:py-8">
      <PageHeader
        title="Awards"
        description="Confirmed cycle awards and payouts."
        breadcrumb={
          <p className="text-sm font-medium text-emerald-800">
            <Link href={`/${locale}/home`} className="hover:underline">
              Home
            </Link>
            <span className="mx-2 text-slate-400">/</span>
            <Link href={`/${locale}/kameti`} className="hover:underline">
              Kameti
            </Link>
            <span className="mx-2 text-slate-400">/</span>
            Awards
          </p>
        }
      />

      {awards.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="font-medium text-slate-900">No awards yet</p>
          <p className="mt-2 text-sm text-slate-600">
            Confirm winners on a cycle; the award opens after confirmation.
          </p>
          <Link
            href={`/${locale}/kameti/cycles`}
            className="mt-4 inline-flex min-h-11 items-center font-semibold text-emerald-800 hover:underline"
          >
            Go to cycles →
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {awards.map((award) => (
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
    </main>
  );
}
