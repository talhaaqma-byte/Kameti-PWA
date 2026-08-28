import { getTranslations } from "next-intl/server";
import type { ReactElement } from "react";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";
import { LocaleToggle } from "@/components/shell/LocaleToggle";
import { sanitizeReturnTo } from "@/lib/auth/return-to";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface LoginPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
}

export default async function LoginPage({
  params,
  searchParams,
}: LoginPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const t = await getTranslations("auth");
  const query = await searchParams;
  const requestedReturnTo =
    typeof query.returnTo === "string" ? query.returnTo : undefined;

  return (
    <AuthCard
      title={t("welcomeBack")}
      description={t("signInDescription")}
      footer={<LocaleToggle locale={locale} />}
    >
      <LoginForm
        locale={locale}
        returnTo={sanitizeReturnTo(requestedReturnTo, `/${locale}/home`)}
      />
    </AuthCard>
  );
}
