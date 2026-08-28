import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { AwardDetail } from "@/lib/data/reads/awards";
import type { PkrNonnegativeString } from "@/types/domain";
import { PayoutTimeline } from "./PayoutTimeline";

interface AwardDetailProps {
  award: AwardDetail;
}

export function AwardDetailView({ award }: AwardDetailProps): ReactElement {
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          Cycle {award.cycleNo} award
        </h2>
        <p className="mt-1 text-sm capitalize text-slate-600">
          Status: {award.status} · Confirmed {award.confirmedOn}
        </p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Total entitlement</dt>
            <dd className="font-semibold">
              {formatPkr(award.totalEntitlementPkr as PkrNonnegativeString, "en")}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Paid so far</dt>
            <dd className="font-semibold">
              {formatPkr(award.totalPaidPkr as PkrNonnegativeString, "en")}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-semibold text-slate-950">
          Winning positions
        </h3>
        <ul className="mt-3 space-y-2 text-sm">
          {award.positions.map((position) => (
            <li key={position.id} className="flex justify-between gap-3">
              <span>{position.positionCode}</span>
              <span>
                {formatPkr(position.cycleRatePkr as PkrNonnegativeString, "en")}
                /day
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6">
        <h3 className="text-base font-semibold text-slate-950">Beneficiaries</h3>
        <p className="mt-1 text-sm text-slate-600">
          Legal entitlement from ownership across all cycles. Arrears do not
          reduce these amounts.
        </p>
        <ul className="mt-3 divide-y divide-slate-100">
          {award.beneficiaries.map((beneficiary) => (
            <li key={beneficiary.id} className="py-3 text-sm">
              <p className="font-medium text-slate-950">
                {beneficiary.displayName}
              </p>
              <p className="text-slate-600">
                Entitlement{" "}
                {formatPkr(
                  beneficiary.entitlementPkr as PkrNonnegativeString,
                  "en",
                )}{" "}
                · Paid{" "}
                {formatPkr(beneficiary.paidPkr as PkrNonnegativeString, "en")} ·
                Remaining{" "}
                {formatPkr(
                  beneficiary.remainingPkr as PkrNonnegativeString,
                  "en",
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <PayoutTimeline payouts={award.payouts} />
    </div>
  );
}
