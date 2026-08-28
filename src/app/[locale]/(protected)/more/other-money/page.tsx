import Link from "next/link";
import type { ReactElement } from "react";
import { OtherMoneyForm } from "@/components/forms/OtherMoneyForm";
import {
  SetupErrorPanel,
  SetupForbiddenPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getCurrentCash } from "@/lib/data/reads/home";
import { listRecentOtherTransactions } from "@/lib/data/reads/ledger";
import { formatPkr } from "@/lib/money/pkr";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { PkrNonnegativeString } from "@/types/domain";

interface OtherMoneyPageProps {
  params: Promise<{ locale: string }>;
}

export default async function OtherMoneyPage({
  params,
}: OtherMoneyPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Other money could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Other money could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;

  if (membership.membershipRole !== "admin") {
    return (
      <SetupForbiddenPanel
        locale={locale}
        title="Other money is Admin-only"
        description="You do not have permission to record other income or expense."
      />
    );
  }

  const groupActive = membership.groupStatus === "active";
  const [cash, recent] = await Promise.all([
    groupActive
      ? getCurrentCash(membership.groupId)
      : Promise.resolve(null),
    listRecentOtherTransactions(membership.groupId),
  ]);

  return (
    <SetupPageShell
      locale={locale}
      title="Other money"
      description="Record controlled other income or expense with a mandatory reason. Entries post to the immutable ledger."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Other money
        </p>
      }
    >
      {!groupActive ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Other money unlocks after cutover activation.
        </p>
      ) : (
        <>
          <OtherMoneyForm
            groupId={membership.groupId}
            currentCashPkr={cash?.cashPkr ?? null}
            enabled
          />

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-950">
              Recent other transactions
            </h2>
            {recent.length === 0 ? (
              <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                No other income or expense recorded yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {recent.map((row) => (
                  <li
                    key={row.id}
                    className="rounded-3xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold capitalize text-slate-950">
                          {row.kind}
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          {row.transactionDate} · {row.reason}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-900">
                          {formatPkr(
                            row.amountPkr as PkrNonnegativeString,
                            "en",
                          )}
                        </p>
                        <Link
                          href={`/${locale}/more/ledger/${row.ledgerEntryId}`}
                          className="mt-1 inline-block text-sm text-emerald-800 hover:underline"
                        >
                          Ledger
                        </Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </SetupPageShell>
  );
}
