import Link from "next/link";
import type { ReactElement } from "react";
import { BorrowerForm } from "@/components/loans/BorrowerForm";
import { BorrowerList } from "@/components/loans/BorrowerList";
import { IssueLoanForm } from "@/components/loans/IssueLoanForm";
import { LoanList } from "@/components/loans/LoanList";
import { LoanSummary } from "@/components/loans/LoanSummary";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getCurrentCash } from "@/lib/data/reads/home";
import { getBorrowers, getLoans } from "@/lib/data/reads/loans";
import { getParticipants } from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface LoansPageProps {
  params: Promise<{ locale: string }>;
}

export default async function LoansPage({
  params,
}: LoansPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Loans could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Loans could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const groupActive = membership.groupStatus === "active";
  const canWrite =
    groupActive &&
    (membership.membershipRole === "admin" ||
      membership.membershipRole === "operator");

  const [borrowers, loans, participants, cash] = await Promise.all([
    getBorrowers(membership.groupId),
    getLoans(membership.groupId),
    getParticipants(membership.groupId),
    groupActive ? getCurrentCash(membership.groupId) : Promise.resolve(null),
  ]);

  const openLoans = loans.filter((loan) => loan.status !== "repaid");
  const peopleOweUs = openLoans
    .reduce((sum, loan) => sum + BigInt(loan.outstandingPkr), 0n)
    .toString();

  return (
    <SetupPageShell
      locale={locale}
      title="Loans"
      description="Issue loans from pool cash and record repayments. Cash available and outstanding are kept separate."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Loans
        </p>
      }
    >
      {!groupActive ? (
        <p className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
          Loans unlock after cutover activation.
        </p>
      ) : (
        <>
          <LoanSummary
            peopleOweUsPkr={peopleOweUs}
            openLoanCount={openLoans.length}
            currentCashPkr={cash?.cashPkr ?? null}
          />

          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-950">Open and closed loans</h2>
            <LoanList locale={locale} loans={loans} />
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-950">Issue loan</h2>
            <IssueLoanForm
              groupId={membership.groupId}
              borrowers={borrowers}
              currentCashPkr={cash?.cashPkr ?? null}
              enabled={canWrite}
            />
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-950">Borrowers</h2>
            <BorrowerList borrowers={borrowers} />
            <BorrowerForm
              groupId={membership.groupId}
              participants={participants}
              enabled={canWrite}
            />
          </section>
        </>
      )}
    </SetupPageShell>
  );
}
