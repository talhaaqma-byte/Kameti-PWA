"use client";

import { useMemo, useState, type ReactElement } from "react";
import type { UUID } from "@/types/domain";
import { MembershipActionDialog } from "./MembershipActionDialog";

export interface GroupMemberRow {
  membership_id: string;
  user_id: string;
  display_name: string;
  membership_role: "admin" | "operator";
  is_active: boolean;
  joined_at: string;
  membership_version: number;
}

interface UserListProps {
  groupId: UUID;
  members: readonly GroupMemberRow[];
  currentUserId: string;
}

type PendingAction =
  | {
      membership: GroupMemberRow;
      action: "make_admin" | "make_operator" | "revoke" | "restore";
    }
  | null;

function statusLabel(member: GroupMemberRow): string {
  return member.is_active ? "Active" : "Revoked";
}

export function UserList({
  groupId,
  members,
  currentUserId,
}: UserListProps): ReactElement {
  const [pending, setPending] = useState<PendingAction>(null);

  const activeAdminCount = useMemo(
    () =>
      members.filter(
        (member) => member.is_active && member.membership_role === "admin",
      ).length,
    [members],
  );

  if (members.length === 0) {
    return (
      <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <h2 className="text-lg font-semibold text-slate-950">No users yet</h2>
        <p className="mt-2 text-sm text-slate-600">
          Invite an Admin or Operator to start managing this group together.
        </p>
      </section>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {members.map((member) => {
          const isSelf = member.user_id === currentUserId;
          const isLastAdmin =
            member.is_active &&
            member.membership_role === "admin" &&
            activeAdminCount <= 1;

          return (
            <li
              key={member.membership_id}
              className="rounded-3xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-950">
                    {member.display_name}
                    {isSelf ? (
                      <span className="ms-2 text-sm font-medium text-slate-500">
                        (you)
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-sm capitalize text-slate-600">
                    {member.membership_role} · {statusLabel(member)}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {member.is_active && member.membership_role === "operator" ? (
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-800"
                      onClick={() =>
                        setPending({ membership: member, action: "make_admin" })
                      }
                    >
                      Make Admin
                    </button>
                  ) : null}

                  {member.is_active &&
                  member.membership_role === "admin" &&
                  !isLastAdmin ? (
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-800"
                      onClick={() =>
                        setPending({
                          membership: member,
                          action: "make_operator",
                        })
                      }
                    >
                      Make Operator
                    </button>
                  ) : null}

                  {member.is_active ? (
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-red-200 px-3 text-sm font-semibold text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={isLastAdmin}
                      title={
                        isLastAdmin
                          ? "Add another Admin before revoking the last Admin."
                          : undefined
                      }
                      onClick={() =>
                        setPending({ membership: member, action: "revoke" })
                      }
                    >
                      Revoke
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="min-h-11 rounded-xl border border-emerald-200 px-3 text-sm font-semibold text-emerald-800"
                      onClick={() =>
                        setPending({ membership: member, action: "restore" })
                      }
                    >
                      Restore
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {pending ? (
        <MembershipActionDialog
          groupId={groupId}
          membership={pending.membership}
          action={pending.action}
          open
          onClose={() => setPending(null)}
        />
      ) : null}
    </>
  );
}
