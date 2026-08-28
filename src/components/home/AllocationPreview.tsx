import type { ReactElement } from "react";
import type { ContributionAllocation } from "@/lib/data/commands/contributions";
import { formatPkr } from "@/lib/money/pkr";
import type { PkrNonnegativeString } from "@/types/domain";

interface AllocationPreviewProps {
  allocations: ContributionAllocation[];
  isLoading?: boolean;
}

export function AllocationPreview({
  allocations,
  isLoading = false,
}: AllocationPreviewProps): ReactElement | null {
  if (isLoading) {
    return (
      <p className="text-sm text-slate-500" role="status">
        Preparing allocation preview…
      </p>
    );
  }

  if (allocations.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Allocation preview"
      className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
    >
      <h3 className="text-sm font-semibold text-slate-900">
        Oldest unpaid cycle first
      </h3>
      <ul className="mt-2 space-y-1 text-sm text-slate-700">
        {allocations.map((allocation) => (
          <li key={`${allocation.cycleId}-${allocation.positionId}-${allocation.allocationOrder}`}>
            Order {allocation.allocationOrder}:{" "}
            {formatPkr(allocation.amountPkr as PkrNonnegativeString, "en")}
          </li>
        ))}
      </ul>
    </section>
  );
}
