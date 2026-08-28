import type { ReactElement } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface ForgotPasswordPageProps {
  params: Promise<{ locale: string }>;
}

export default async function ForgotPasswordPage({
  params,
}: ForgotPasswordPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);

  return (
    <AuthCard
      title="Reset your password"
      description="Enter your email. We will send instructions if an account exists."
    >
      <ForgotPasswordForm locale={locale} />
    </AuthCard>
  );
}
