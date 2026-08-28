import Link from "next/link";
import type { ReactElement } from "react";
import { LoanDetailView } from "@/components/loans/LoanDetail";
import { RepaymentForm } from "@/components/loans/RepaymentForm";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getLoanDetail } from "@/lib/data/reads/loans";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { UUID } from "@/types/domain";

interface LoanDetailPageProps {
  params: Promise<{ locale: string; loanId: string }>;
}

export default async function LoanDetailPage({
  params,
}: LoanDetailPageProps): Promise<ReactElement> {
  const { locale: localeParam, loanId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Loan could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Loan could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const loan = await getLoanDetail(membership.groupId, loanId as UUID);

  if (!loan) {
    return (
      <SetupErrorPanel
        title="Loan not found"
        description="This loan may not exist in your group."
      />
    );
  }

  const canWrite =
    membership.groupStatus === "active" &&
    (membership.membershipRole === "admin" ||
      membership.membershipRole === "operator");

  return (
    <SetupPageShell
      locale={locale}
      title={`Loan ${loan.loanNumber}`}
      description="Original principal, repayments, and remaining outstanding."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link href={`/${locale}/loans`} className="hover:underline">
            Loans
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          {loan.loanNumber}
        </p>
      }
    >
      <LoanDetailView loan={loan} />
      <RepaymentForm
        groupId={membership.groupId}
        loan={loan}
        enabled={canWrite}
      />
    </SetupPageShell>
  );
}
