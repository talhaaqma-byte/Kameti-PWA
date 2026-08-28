import type { ReactElement } from "react";
import type { BorrowerRow } from "@/lib/data/reads/loans";

interface BorrowerListProps {
  borrowers: BorrowerRow[];
}

export function BorrowerList({ borrowers }: BorrowerListProps): ReactElement {
  if (borrowers.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        No borrowers yet. Add a participant or external borrower first.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
      {borrowers.map((borrower) => (
        <li
          key={borrower.id}
          className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
        >
          <span className="font-medium text-slate-950">{borrower.displayName}</span>
          <span className="capitalize text-slate-500">{borrower.kind}</span>
        </li>
      ))}
    </ul>
  );
}
