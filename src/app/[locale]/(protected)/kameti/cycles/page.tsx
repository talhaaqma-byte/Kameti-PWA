import Link from "next/link";
import type { ReactElement } from "react";
import { CycleForm } from "@/components/kameti/CycleForm";
import { CycleList } from "@/components/kameti/CycleList";
import {
  SetupErrorPanel,
  SetupPageShell,
  SetupReadOnlyNotice,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getCycles, getGroupSetup } from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface CyclesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function CyclesPage({
  params,
}: CyclesPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Cycles could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Cycles could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const [group, cycles] = await Promise.all([
    getGroupSetup(membership.groupId),
    getCycles(membership.groupId),
  ]);

  if (!group) {
    return (
      <SetupErrorPanel
        title="Cycles could not be loaded"
        description="Group configuration is unavailable."
      />
    );
  }

  const nextCycleNo =
    cycles.length === 0 ? 1 : Math.max(...cycles.map((c) => c.cycleNo)) + 1;

  return (
    <SetupPageShell
      locale={locale}
      title="Cycles"
      description="Plan, activate, and close collection cycles. Operators can review cycle state but cannot change it."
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
          Cycles
        </p>
      }
    >
      {membership.membershipRole === "operator" ? <SetupReadOnlyNotice /> : null}

      <section aria-labelledby="cycle-list-heading" className="space-y-4">
        <h2 id="cycle-list-heading" className="text-lg font-semibold text-slate-950">
          Scheduled cycles
        </h2>
        <CycleList
          groupId={membership.groupId}
          cycles={cycles}
          role={membership.membershipRole}
          locale={locale}
        />
      </section>

      {membership.membershipRole === "admin" ? (
        <section
          className="rounded-3xl border border-slate-200 bg-white p-6"
          aria-labelledby="create-cycle-heading"
        >
          <h2
            id="create-cycle-heading"
            className="text-lg font-semibold text-slate-950"
          >
            Create cycle
          </h2>
          <div className="mt-4">
            <CycleForm
              groupId={membership.groupId}
              nextCycleNo={nextCycleNo}
              maxCycleCount={group.cycleCount}
              role={membership.membershipRole}
            />
          </div>
        </section>
      ) : null}
    </SetupPageShell>
  );
}
