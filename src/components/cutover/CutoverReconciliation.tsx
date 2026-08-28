import type { ReactElement } from "react";
import { formatPkr } from "@/lib/money/pkr";
import type { CutoverValidation } from "@/types/cutover";
import type { PkrNonnegativeString } from "@/types/domain";

interface CutoverReconciliationProps {
  validation: CutoverValidation | null;
  declaredCashPkr: string | null;
}

export function CutoverReconciliation({
  validation,
  declaredCashPkr,
}: CutoverReconciliationProps): ReactElement {
  const declared = validation?.declaredCashPkr ?? declaredCashPkr ?? "0";
  const computed = validation?.computedCashPkr ?? "0";
  const difference = validation?.differencePkr ?? declared;
  const isBalanced = validation?.valid === true && difference === "0";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-950">Cash reconciliation</h3>
      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-600">Declared physical cash</dt>
          <dd className="font-semibold text-slate-950">
            {formatPkr(declared as PkrNonnegativeString, "en")}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-600">Computed ledger cash</dt>
          <dd className="font-semibold text-slate-950">
            {formatPkr(computed as PkrNonnegativeString, "en")}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-600">Difference</dt>
          <dd
            className={`font-semibold ${
              isBalanced ? "text-emerald-700" : "text-red-700"
            }`}
          >
            {formatPkr(difference as PkrNonnegativeString, "en")}
          </dd>
        </div>
      </dl>
    </section>
  );
}
