"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactElement } from "react";
import { useForm } from "react-hook-form";
import { signInAction } from "@/actions/auth";
import { loginSchema, type LoginInput } from "@/schemas/auth";

interface LoginFormProps {
  locale: "en" | "ur";
  returnTo?: string;
}

export function LoginForm({
  locale,
  returnTo,
}: LoginFormProps): ReactElement {
  const router = useRouter();
  const t = useTranslations("auth");
  const tCommon = useTranslations("common");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", returnTo },
  });

  const onSubmit = async (values: LoginInput): Promise<void> => {
    setSubmitError(null);
    try {
      const result = await signInAction(values);
      if (!result.ok) {
        setSubmitError(t("signInFailed"));
        return;
      }

      router.replace(result.data.redirectTo);
      router.refresh();
    } catch (error: unknown) {
      console.error("Sign-in form failed.", error);
      setSubmitError(tCommon("somethingWentWrong"));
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
          htmlFor="email"
        >
          {t("email")}
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="email-error" className="mt-1 text-sm text-red-700">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between gap-4">
          <label
            className="text-sm font-medium text-slate-800"
            htmlFor="password"
          >
            {t("password")}
          </label>
          <Link
            href={`/${locale}/forgot-password`}
            className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
          >
            {t("forgotPassword")}
          </Link>
        </div>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...register("password")}
        />
        {errors.password ? (
          <p id="password-error" className="mt-1 text-sm text-red-700">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? t("signingIn") : t("signIn")}
      </button>
    </form>
  );
}
