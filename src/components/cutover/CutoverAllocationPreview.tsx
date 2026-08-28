import type { ReactElement } from "react";
import type { CutoverValidationPreview } from "@/types/cutover";

interface CutoverAllocationPreviewProps {
  preview: CutoverValidationPreview | null;
}

export function CutoverAllocationPreview({
  preview,
}: CutoverAllocationPreviewProps): ReactElement | null {
  if (!preview) {
    return null;
  }

  return (
    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-slate-500">Allocations</dt>
        <dd className="font-semibold text-slate-950">
          {preview.contributionAllocations}
        </dd>
      </div>
      <div>
        <dt className="text-slate-500">Awards</dt>
        <dd className="font-semibold text-slate-950">{preview.awards}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Beneficiaries</dt>
        <dd className="font-semibold text-slate-950">
          {preview.beneficiaries}
        </dd>
      </div>
      <div>
        <dt className="text-slate-500">Loans</dt>
        <dd className="font-semibold text-slate-950">{preview.loans}</dd>
      </div>
      <div>
        <dt className="text-slate-500">Ledger entries</dt>
        <dd className="font-semibold text-slate-950">
          {preview.ledgerEntries}
        </dd>
      </div>
    </dl>
  );
}
