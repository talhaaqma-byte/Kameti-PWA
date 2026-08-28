import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { AwardPayoutRow } from "@/lib/data/reads/awards";
import type { PkrNonnegativeString } from "@/types/domain";

interface PayoutTimelineProps {
  payouts: AwardPayoutRow[];
}

export function PayoutTimeline({ payouts }: PayoutTimelineProps): ReactElement {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6">
      <h3 className="text-base font-semibold text-slate-950">
        Payout installments
      </h3>
      {payouts.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">No payouts recorded yet.</p>
      ) : (
        <ol className="mt-3 space-y-3 text-sm">
          {payouts.map((payout) => (
            <li
              key={payout.id}
              className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"
            >
              <div>
                <p className="font-medium text-slate-950">
                  {payout.beneficiaryName}
                </p>
                <p className="text-slate-500">
                  {payout.transactionDate}
                  {payout.reference ? ` · ${payout.reference}` : ""}
                </p>
              </div>
              <p className="font-semibold text-red-700">
                −{formatPkr(payout.amountPkr as PkrNonnegativeString, "en")}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
