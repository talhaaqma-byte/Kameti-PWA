"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { inviteUserAction } from "@/actions/users";
import { inviteUserSchema } from "@/schemas/users";
import type { BusinessErrorCode } from "@/types/actions";
import type { UUID } from "@/types/domain";

const inviteFormSchema = inviteUserSchema.omit({ groupId: true });

type InviteFormValues = z.infer<typeof inviteFormSchema>;

interface InviteUserFormProps {
  groupId: UUID;
  onSuccess?: () => void;
}

function inviteErrorMessage(code: BusinessErrorCode): string {
  switch (code) {
    case "INVITE_ALREADY_PENDING":
      return "An invitation is already pending for this email.";
    case "FORBIDDEN":
      return "You do not have permission to invite users.";
    case "RATE_LIMITED":
      return "Too many invitations were sent. Try again later.";
    case "VALIDATION_FAILED":
      return "Check the invitation details and try again.";
    case "UNAUTHENTICATED":
      return "Your session expired. Sign in again to continue.";
    default:
      return "Invitation could not be sent. Please try again.";
  }
}

export function InviteUserForm({
  groupId,
  onSuccess,
}: InviteUserFormProps): ReactElement {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: {
      email: "",
      displayName: "",
      role: "operator",
    },
  });

  const onSubmit = async (values: InviteFormValues): Promise<void> => {
    setSubmitError(null);
    setSuccessMessage(null);

    try {
      const result = await inviteUserAction({
        ...values,
        groupId,
      });

      if (!result.ok) {
        setSubmitError(inviteErrorMessage(result.error.code));
        return;
      }

      reset({ email: "", displayName: "", role: "operator" });
      setSuccessMessage(
        "Invitation sent. The person can join after accepting the email link.",
      );
      onSuccess?.();
      router.refresh();
    } catch (error: unknown) {
      console.error("Invite form submission failed.", error);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      {submitError ? (
        <p
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {submitError}
        </p>
      ) : null}

      {successMessage ? (
        <p
          className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          role="status"
        >
          {successMessage}
        </p>
      ) : null}

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="invite-display-name"
        >
          Display name
        </label>
        <input
          id="invite-display-name"
          type="text"
          autoComplete="name"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.displayName)}
          aria-describedby={
            errors.displayName ? "invite-display-name-error" : undefined
          }
          {...register("displayName")}
        />
        {errors.displayName ? (
          <p
            id="invite-display-name-error"
            className="mt-1 text-sm text-red-700"
          >
            Enter a display name between 1 and 120 characters.
          </p>
        ) : null}
      </div>

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="invite-email"
        >
          Email
        </label>
        <input
          id="invite-email"
          type="email"
          autoComplete="email"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "invite-email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="invite-email-error" className="mt-1 text-sm text-red-700">
            Enter a valid email address.
          </p>
        ) : null}
      </div>

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="invite-role"
        >
          Role
        </label>
        <select
          id="invite-role"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.role)}
          {...register("role")}
        >
          <option value="operator">Operator</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Sending invitation…" : "Send invitation"}
      </button>
    </form>
  );
}
