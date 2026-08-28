import Link from "next/link";
import type { ReactElement } from "react";
import { ReversalReplacementForm } from "@/components/forms/ReversalReplacementForm";
import { LedgerDetail } from "@/components/ledger/LedgerDetail";
import {
  SetupErrorPanel,
  SetupPageShell,
} from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { createServerSupabase } from "@/lib/supabase/server";
import { getLedgerEntryDetail } from "@/lib/data/reads/ledger";
import { getBorrowers, getLoans } from "@/lib/data/reads/loans";
import { getParticipants } from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";
import type { UUID } from "@/types/domain";

interface LedgerEntryPageProps {
  params: Promise<{ locale: string; entryId: string }>;
}

async function listBeneficiaryOptions(
  groupId: UUID,
): Promise<Array<{ id: UUID; label: string }>> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("award_beneficiaries")
      .select("id, people(display_name)")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Beneficiary options failed.", {
        groupId,
        code: error.code,
      });
      return [];
    }

    return (data ?? []).flatMap((row) => {
      const person = row.people;
      if (
        typeof row.id !== "string" ||
        !person ||
        Array.isArray(person) ||
        typeof person.display_name !== "string"
      ) {
        return [];
      }
      return [
        {
          id: row.id as UUID,
          label: person.display_name,
        },
      ];
    });
  } catch (error: unknown) {
    console.error("Beneficiary options reader failed.", { groupId, error });
    return [];
  }
}

export default async function LedgerEntryPage({
  params,
}: LedgerEntryPageProps): Promise<ReactElement> {
  const { locale: localeParam, entryId } = await params;
  const locale = await resolveLocale(Promise.resolve({ locale: localeParam }));
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title="Ledger entry could not be loaded"
        description="Check your connection and try again."
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title="Ledger entry could not be loaded"
        description="Sign in with a group membership to continue."
      />
    );
  }

  const { membership } = membershipState;
  const entry = await getLedgerEntryDetail(
    membership.groupId,
    entryId as UUID,
  );

  if (!entry) {
    return (
      <SetupErrorPanel
        title="Ledger entry not found"
        description="This entry may not exist in your group."
      />
    );
  }

  const isAdmin = membership.membershipRole === "admin";
  const canReverse =
    isAdmin &&
    membership.groupStatus === "active" &&
    entry.canReverse;

  const [participants, borrowers, loans, beneficiaries] = canReverse
    ? await Promise.all([
        getParticipants(membership.groupId),
        getBorrowers(membership.groupId),
        getLoans(membership.groupId),
        listBeneficiaryOptions(membership.groupId),
      ])
    : [[], [], [], []];

  return (
    <SetupPageShell
      locale={locale}
      title="Ledger entry"
      description="Immutable detail. Corrections use reverse-and-replace — never edit or delete."
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            Home
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          <Link href={`/${locale}/more/ledger`} className="hover:underline">
            Ledger
          </Link>
          <span className="mx-2 text-slate-400">/</span>
          Detail
        </p>
      }
    >
      <LedgerDetail locale={locale} entry={entry} />
      <ReversalReplacementForm
        groupId={membership.groupId}
        entry={entry}
        participants={participants.map((row) => ({
          id: row.id,
          label: `${row.displayName} (${row.participantNumber})`,
        }))}
        borrowers={borrowers.map((row) => ({
          id: row.id,
          label: row.displayName,
        }))}
        loans={loans.map((row) => ({
          id: row.id,
          label: `${row.loanNumber} · ${row.borrowerName}`,
        }))}
        beneficiaries={beneficiaries}
        enabled={canReverse}
      />
    </SetupPageShell>
  );
}
