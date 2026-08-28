"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { requestPasswordResetAction } from "@/actions/auth";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/schemas/auth";

interface ForgotPasswordFormProps {
  locale: "en" | "ur";
}

export function ForgotPasswordForm({
  locale,
}: ForgotPasswordFormProps): ReactElement {
  const [isComplete, setIsComplete] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotPasswordInput): Promise<void> => {
    try {
      await requestPasswordResetAction(values);
      setIsComplete(true);
    } catch (error: unknown) {
      console.error("Password reset form failed.", error);
      setIsComplete(true);
    }
  };

  if (isComplete) {
    return (
      <div role="status">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900">
          If an account exists for that email, password reset instructions
          have been sent.
        </p>
        <Link
          href={`/${locale}/login`}
          className="mt-6 inline-flex min-h-11 items-center font-semibold text-emerald-700"
        >
          Return to sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
    >
      <div>
        <label
          className="text-sm font-medium text-slate-800"
          htmlFor="reset-email"
        >
          Email
        </label>
        <input
          id="reset-email"
          type="email"
          autoComplete="email"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "reset-email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="reset-email-error" className="mt-1 text-sm text-red-700">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        {isSubmitting ? "Sending…" : "Send reset instructions"}
      </button>

      <Link
        href={`/${locale}/login`}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700"
      >
        Return to sign in
      </Link>
    </form>
  );
}
