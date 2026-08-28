import Link from "next/link";
import type { ReactElement } from "react";
import type { CutoverParticipantOption } from "@/types/cutover";
import type { CutoverStepProps } from "./types";

interface CutoverPeopleSharesStepProps extends CutoverStepProps {
  participants: CutoverParticipantOption[];
}

export function CutoverPeopleSharesStep({
  context,
  participants,
}: CutoverPeopleSharesStepProps): ReactElement {
  return (
    <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-slate-950">People and shares</h2>
      <p className="text-sm text-slate-600">
        Confirm participants and share positions before entering historical money
        lines.
      </p>
      {participants.length === 0 ? (
        <p className="text-sm text-slate-600">
          No participants yet. Add people and share positions first.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {participants.map((participant) => (
            <li
              key={participant.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <span className="font-medium text-slate-950">
                {participant.displayName}
              </span>
              <span className="text-slate-500">{participant.participantNumber}</span>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={`/${context.locale}/people`}
        className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800"
      >
        Manage people
      </Link>
    </section>
  );
}
