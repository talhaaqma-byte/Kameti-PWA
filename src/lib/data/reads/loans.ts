import { createServerSupabase } from "@/lib/supabase/server";
import { calculateLoanOutstanding } from "@/lib/domain/loan";
import type { BusinessDate, UUID } from "@/types/domain";

export interface BorrowerRow {
  id: UUID;
  kind: "participant" | "external";
  personId: UUID;
  participantId: UUID | null;
  displayName: string;
  phoneE164: string | null;
}

export interface LoanRow {
  id: UUID;
  borrowerId: UUID;
  borrowerName: string;
  loanNumber: string;
  principalPkr: string;
  repaidPkr: string;
  outstandingPkr: string;
  disbursedOn: BusinessDate;
  status: "open" | "partial" | "repaid";
  notes: string | null;
}

export interface LoanRepaymentRow {
  id: UUID;
  amountPkr: string;
  transactionDate: BusinessDate;
  reference: string | null;
  notes: string | null;
  createdAt: string;
}

export interface LoanDetail extends LoanRow {
  repayments: LoanRepaymentRow[];
}

export async function getBorrowers(groupId: UUID): Promise<BorrowerRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("borrowers")
      .select("id, kind, person_id, participant_id, people(display_name, phone_e164)")
      .eq("group_id", groupId)
      .is("archived_at", null)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Borrowers read failed.", { groupId, code: error.code });
      return [];
    }

    return (data ?? []).flatMap((row) => {
      const person = row.people;
      if (!person || Array.isArray(person) || typeof person.display_name !== "string") {
        return [];
      }
      return [
        {
          id: row.id as UUID,
          kind: row.kind,
          personId: row.person_id as UUID,
          participantId: row.participant_id as UUID | null,
          displayName: person.display_name,
          phoneE164:
            typeof person.phone_e164 === "string" ? person.phone_e164 : null,
        },
      ];
    });
  } catch (error: unknown) {
    console.error("Borrowers reader failed.", { groupId, error });
    return [];
  }
}

export async function getLoans(groupId: UUID): Promise<LoanRow[]> {
  try {
    const supabase = await createServerSupabase();
    const { data: loans, error } = await supabase
      .from("loans")
      .select(
        "id, borrower_id, loan_number, principal_pkr, disbursed_on, status, notes, borrowers(people(display_name))",
      )
      .eq("group_id", groupId)
      .order("disbursed_on", { ascending: false });

    if (error) {
      console.error("Loans read failed.", { groupId, code: error.code });
      return [];
    }

    const results: LoanRow[] = [];
    for (const loan of loans ?? []) {
      const { data: repayments, error: repayError } = await supabase
        .from("loan_repayments")
        .select("amount_pkr")
        .eq("group_id", groupId)
        .eq("loan_id", loan.id);

      if (repayError) {
        console.error("Loan repayments sum failed.", {
          groupId,
          loanId: loan.id,
          code: repayError.code,
        });
        continue;
      }

      const repaid = (repayments ?? []).reduce(
        (sum, row) => sum + BigInt(row.amount_pkr),
        0n,
      );
      const principal = String(loan.principal_pkr);
      const repaidPkr = repaid.toString();

      const borrower = loan.borrowers;
      let borrowerName = "Borrower";
      if (borrower && !Array.isArray(borrower)) {
        const person = borrower.people;
        if (person && !Array.isArray(person) && typeof person.display_name === "string") {
          borrowerName = person.display_name;
        }
      }

      results.push({
        id: loan.id as UUID,
        borrowerId: loan.borrower_id as UUID,
        borrowerName,
        loanNumber: loan.loan_number,
        principalPkr: principal,
        repaidPkr,
        outstandingPkr: calculateLoanOutstanding(principal, repaidPkr),
        disbursedOn: loan.disbursed_on as BusinessDate,
        status: loan.status,
        notes: loan.notes,
      });
    }

    return results;
  } catch (error: unknown) {
    console.error("Loans reader failed.", { groupId, error });
    return [];
  }
}

export async function getLoanDetail(
  groupId: UUID,
  loanId: UUID,
): Promise<LoanDetail | null> {
  try {
    const loans = await getLoans(groupId);
    const loan = loans.find((row) => row.id === loanId);
    if (!loan) {
      return null;
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("loan_repayments")
      .select("id, amount_pkr, transaction_date, reference, notes, created_at")
      .eq("group_id", groupId)
      .eq("loan_id", loanId)
      .order("transaction_date", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Loan detail repayments failed.", {
        groupId,
        loanId,
        code: error.code,
      });
      return { ...loan, repayments: [] };
    }

    return {
      ...loan,
      repayments: (data ?? []).map((row) => ({
        id: row.id as UUID,
        amountPkr: String(row.amount_pkr),
        transactionDate: row.transaction_date as BusinessDate,
        reference: row.reference,
        notes: row.notes,
        createdAt: row.created_at,
      })),
    };
  } catch (error: unknown) {
    console.error("Loan detail reader failed.", { groupId, loanId, error });
    return null;
  }
}
