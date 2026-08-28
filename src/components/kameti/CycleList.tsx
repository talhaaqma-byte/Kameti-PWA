"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import {
  activateCycleAction,
  closeCycleAction,
} from "@/actions/cycles";
import { formatBusinessDate } from "@/lib/dates/business-date";
import { karachiToday } from "@/lib/dates/business-date";
import type { CycleRow } from "@/lib/data/reads/setup";
import type { MembershipRole } from "@/lib/auth/page-membership";
import { setupErrorMessage } from "@/lib/ui/setup-error-messages";
import type { SupportedLocale } from "@/types/domain";
import type { UUID } from "@/types/domain";

interface CycleListProps {
  groupId: UUID;
  cycles: CycleRow[];
  role: MembershipRole;
  locale: SupportedLocale;
}

function statusLabel(status: CycleRow["status"]): string {
  switch (status) {
    case "planned":
      return "Planned";
    case "active":
      return "Active";
    case "closed":
      return "Closed";
    case "cancelled":
      return "Cancelled";
  }
}

export function CycleList({
  groupId,
  cycles,
  role,
  locale,
}: CycleListProps): ReactElement {
  const router = useRouter();
  const [pendingCycleId, setPendingCycleId] = useState<UUID | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (cycles.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <p className="font-medium text-slate-900">No cycles yet</p>
        <p className="mt-2 text-sm text-slate-600">
          {role === "admin"
            ? "Create the first cycle to begin scheduling obligations."
            : "An Admin must create the first cycle."}
        </p>
      </div>
    );
  }

  const runAction = async (
    cycle: CycleRow,
    action: "activate" | "close",
  ): Promise<void> => {
    setActionError(null);
    setPendingCycleId(cycle.id);

    try {
      const idempotencyKey = crypto.randomUUID();
      const result =
        action === "activate"
          ? await activateCycleAction({ groupId, cycleId: cycle.id, idempotencyKey })
          : await closeCycleAction({
              groupId,
              cycleId: cycle.id,
              closedOn: cycle.endDate,
              idempotencyKey,
            });

      if (!result.ok) {
        setActionError(setupErrorMessage(result.error.code));
        return;
      }

      router.refresh();
    } catch (error: unknown) {
      console.error("Cycle state action failed.", error);
      setActionError("Something went wrong. Please try again.");
    } finally {
      setPendingCycleId(null);
    }
  };

  return (
    <div className="space-y-4">
      {actionError ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {actionError}
        </p>
      ) : null}

      <ul className="space-y-3">
        {cycles.map((cycle) => {
          const isPending = pendingCycleId === cycle.id;
          const canActivate = role === "admin" && cycle.status === "planned";
          const canClose =
            role === "admin" &&
            cycle.status === "active" &&
            cycle.endDate <= karachiToday();

          return (
            <li
              key={cycle.id}
              className="rounded-3xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold text-slate-950">
                    Cycle {cycle.cycleNo}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {formatBusinessDate(cycle.startDate, locale)} –{" "}
                    {formatBusinessDate(cycle.endDate, locale)}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
                  {statusLabel(cycle.status)}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {(cycle.status === "active" || cycle.status === "closed") ? (
                  <Link
                    href={`/${locale}/kameti/cycles/${cycle.id}/collection`}
                    className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800"
                  >
                    Collection
                  </Link>
                ) : null}
                <Link
                  href={`/${locale}/kameti/cycles/${cycle.id}/winner`}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800"
                >
                  Winners
                </Link>
                {role === "admin" && canActivate ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Activate cycle ${cycle.cycleNo}? Planned obligations for this cycle will freeze.`,
                        )
                      ) {
                        void runAction(cycle, "activate");
                      }
                    }}
                    className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {isPending ? "Activating…" : "Activate"}
                  </button>
                ) : null}
                {role === "admin" && canClose ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Close cycle ${cycle.cycleNo}? Arrears remain collectible.`,
                        )
                      ) {
                        void runAction(cycle, "close");
                      }
                    }}
                    className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 disabled:opacity-60"
                  >
                    {isPending ? "Closing…" : "Close"}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
