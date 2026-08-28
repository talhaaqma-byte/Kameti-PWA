import type { ReactElement } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface ResetPasswordPageProps {
  params: Promise<{ locale: string }>;
}

export default async function ResetPasswordPage({
  params,
}: ResetPasswordPageProps): Promise<ReactElement> {
  await resolveLocale(params);

  return (
    <AuthCard
      title="Choose a new password"
      description="Use at least 12 characters with upper- and lowercase letters and a number."
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
