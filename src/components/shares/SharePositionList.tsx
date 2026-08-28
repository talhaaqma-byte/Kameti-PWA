"use client";

import type { ReactElement } from "react";
import { calculateCycleObligationPkr } from "@/lib/domain/obligation";
import type { SharePositionRow } from "@/lib/data/reads/setup";
import type { MembershipRole } from "@/lib/auth/page-membership";
import { RateChangeForm } from "./RateChangeForm";
import { TransferOwnershipForm } from "./TransferOwnershipForm";
import type { ParticipantSummaryRow } from "@/lib/data/reads/setup";
import type { UUID } from "@/types/domain";

interface SharePositionListProps {
  groupId: UUID;
  participantId: UUID;
  positions: SharePositionRow[];
  participants: ParticipantSummaryRow[];
  enrolledFromCycleNo: number;
  maxCycleCount: number;
  role: MembershipRole;
}

function statusLabel(status: string, awardedCycleId: UUID | null): string {
  if (awardedCycleId) {
    return "Awarded";
  }
  switch (status) {
    case "active":
      return "Active";
    case "archived":
      return "Archived";
    default:
      return status;
  }
}

export function SharePositionList({
  groupId,
  participantId,
  positions,
  participants,
  enrolledFromCycleNo,
  maxCycleCount,
  role,
}: SharePositionListProps): ReactElement {
  if (positions.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <p className="font-medium text-slate-900">No share positions</p>
        <p className="mt-2 text-sm text-slate-600">
          {role === "admin"
            ? "Add a share position below to begin scheduling obligations."
            : "An Admin must add share positions for this participant."}
        </p>
      </div>
    );
  }

  const transferCandidates = participants.filter((p) => p.id !== participantId);

  return (
    <ul className="space-y-4">
      {positions.map((position) => {
        const isAwarded = position.awardedCycleId !== null;
        const obligation = calculateCycleObligationPkr(position.dailyRatePkr);

        return (
          <li
            key={position.id}
            className="rounded-3xl border border-slate-200 bg-white p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold text-slate-950">
                  {position.positionCode}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  PKR {position.dailyRatePkr}/day · PKR {obligation}/cycle
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Starts cycle {position.startsCycleNo}
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-700">
                {statusLabel(position.status, position.awardedCycleId)}
              </span>
            </div>

            {role === "admin" && !isAwarded ? (
              <div className="mt-6 space-y-6 border-t border-slate-100 pt-6">
                <RateChangeForm
                  groupId={groupId}
                  positionId={position.id}
                  positionCode={position.positionCode}
                  currentRatePkr={position.dailyRatePkr}
                  minCycleNo={Math.max(enrolledFromCycleNo, position.startsCycleNo)}
                  maxCycleCount={maxCycleCount}
                />
                {transferCandidates.length > 0 ? (
                  <TransferOwnershipForm
                    groupId={groupId}
                    positionId={position.id}
                    positionCode={position.positionCode}
                    candidates={transferCandidates}
                    minCycleNo={Math.max(enrolledFromCycleNo, position.startsCycleNo)}
                    maxCycleCount={maxCycleCount}
                  />
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
