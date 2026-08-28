"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactElement } from "react";
import { signOutAction } from "@/actions/auth";

interface SignOutButtonProps {
  locale: "en" | "ur";
}

export function SignOutButton({ locale }: SignOutButtonProps): ReactElement {
  const router = useRouter();
  const t = useTranslations("common");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSignOut = async (): Promise<void> => {
    setError(null);
    setPending(true);
    try {
      const result = await signOutAction();
      if (!result.ok) {
        setError(t("signOutFailed"));
        return;
      }
      router.replace(`/${locale}/login`);
      router.refresh();
    } catch (err: unknown) {
      console.error("Sign-out button failed.", err);
      setError(t("somethingWentWrong"));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          void onSignOut();
        }}
        className="flex min-h-11 w-full items-center justify-between rounded-3xl border border-slate-200 bg-white px-5 py-4 text-start text-sm font-semibold text-slate-900 hover:border-red-300 disabled:opacity-60"
      >
        <span>{pending ? t("signingOut") : t("signOut")}</span>
        <span className="text-slate-400" aria-hidden>
          →
        </span>
      </button>
      {error ? (
        <p className="px-1 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
