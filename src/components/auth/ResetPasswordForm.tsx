"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { updatePasswordAction } from "@/actions/auth";
import {
  resetPasswordSchema,
  type ResetPasswordInput,
} from "@/schemas/auth";

export function ResetPasswordForm(): ReactElement {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmation: "" },
  });

  const onSubmit = async (values: ResetPasswordInput): Promise<void> => {
    setSubmitError(null);
    try {
      const result = await updatePasswordAction(values);
      if (!result.ok) {
        setSubmitError("Password could not be updated. Request a new link.");
        return;
      }

      router.replace(result.data.redirectTo);
      router.refresh();
    } catch (error: unknown) {
      console.error("Update password form failed.", error);
      setSubmitError("Something went wrong. Please try again.");
    }
  };

  return (
    <form
      className="space-y-5"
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

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="new-password"
        >
          New password
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "new-password-error" : undefined}
          {...register("password")}
        />
        {errors.password ? (
          <p id="new-password-error" className="mt-1 text-sm text-red-700">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="confirm-password"
        >
          Confirm password
        </label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.confirmation)}
          aria-describedby={
            errors.confirmation ? "confirm-password-error" : undefined
          }
          {...register("confirmation")}
        />
        {errors.confirmation ? (
          <p id="confirm-password-error" className="mt-1 text-sm text-red-700">
            {errors.confirmation.message}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {isSubmitting ? "Updating…" : "Update password"}
      </button>
    </form>
  );
}
