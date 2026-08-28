"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactElement } from "react";
import { updateMembershipAction } from "@/actions/users";
import type { BusinessErrorCode } from "@/types/actions";
import type { UUID } from "@/types/domain";
import type { GroupMemberRow } from "./UserList";

type MembershipAction = "make_admin" | "make_operator" | "revoke" | "restore";

interface MembershipActionDialogProps {
  groupId: UUID;
  membership: GroupMemberRow;
  action: MembershipAction;
  open: boolean;
  onClose: () => void;
}

function actionCopy(
  action: MembershipAction,
  displayName: string,
): { title: string; body: string; confirmLabel: string } {
  switch (action) {
    case "make_admin":
      return {
        title: `Make ${displayName} an Admin?`,
        body: "Admins can manage users, setup, and financial configuration for this group.",
        confirmLabel: "Make Admin",
      };
    case "make_operator":
      return {
        title: `Change ${displayName} to Operator?`,
        body: "Operators can record contributions, loans, repayments, and payouts, but cannot manage users or setup.",
        confirmLabel: "Make Operator",
      };
    case "revoke":
      return {
        title: `Revoke access for ${displayName}?`,
        body: "This person will lose access to the group immediately. You can restore access later.",
        confirmLabel: "Revoke access",
      };
    case "restore":
      return {
        title: `Restore access for ${displayName}?`,
        body: "This person will regain their previous role in the group.",
        confirmLabel: "Restore access",
      };
  }
}

function nextMembershipState(
  membership: GroupMemberRow,
  action: MembershipAction,
): { role: "admin" | "operator"; isActive: boolean } {
  switch (action) {
    case "make_admin":
      return { role: "admin", isActive: true };
    case "make_operator":
      return { role: "operator", isActive: true };
    case "revoke":
      return { role: membership.membership_role, isActive: false };
    case "restore":
      return { role: membership.membership_role, isActive: true };
  }
}

function actionErrorMessage(code: BusinessErrorCode): string {
  switch (code) {
    case "FORBIDDEN":
      return "You do not have permission to change memberships.";
    case "STALE_VERSION":
      return "Membership details changed. Refresh and try again.";
    case "INVALID_STATE":
      return "This change would remove the last active Admin. Add another Admin first.";
    case "UNAUTHENTICATED":
      return "Your session expired. Sign in again to continue.";
    default:
      return "Membership could not be updated. Please try again.";
  }
}

export function MembershipActionDialog({
  groupId,
  membership,
  action,
  open,
  onClose,
}: MembershipActionDialogProps): ReactElement | null {
  const router = useRouter();
  const titleId = useId();
  const descriptionId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!open) {
    return null;
  }

  const copy = actionCopy(action, membership.display_name);
  const nextState = nextMembershipState(membership, action);

  const onConfirm = async (): Promise<void> => {
    setError(null);
    setIsSubmitting(true);

    try {
      const result = await updateMembershipAction({
        groupId,
        membershipId: membership.membership_id as UUID,
        role: nextState.role,
        isActive: nextState.isActive,
        expectedVersion: membership.membership_version,
        idempotencyKey: crypto.randomUUID() as UUID,
      });

      if (!result.ok) {
        setError(actionErrorMessage(result.error.code));
        return;
      }

      onClose();
      router.refresh();
    } catch (caught: unknown) {
      console.error("Membership action failed.", caught);
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-4 sm:items-center"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="text-xl font-semibold text-slate-950">
          {copy.title}
        </h2>
        <p id={descriptionId} className="mt-3 text-sm leading-6 text-slate-600">
          {copy.body}
        </p>

        {error ? (
          <p
            className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="min-h-11 rounded-xl border border-slate-300 px-4 font-semibold text-slate-800"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`min-h-11 rounded-xl px-4 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
              action === "revoke"
                ? "bg-red-700 hover:bg-red-800"
                : "bg-emerald-700 hover:bg-emerald-800"
            }`}
            onClick={() => {
              void onConfirm();
            }}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving…" : copy.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
