import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactElement } from "react";
import { InstallApp } from "@/components/pwa/InstallApp";
import { LocaleToggle } from "@/components/shell/LocaleToggle";
import { PageHeader } from "@/components/shell/PageHeader";
import { SignOutButton } from "@/components/shell/SignOutButton";
import { SetupErrorPanel } from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface MoreHubPageProps {
  params: Promise<{ locale: string }>;
}

interface MoreLink {
  href: string;
  label: string;
  description: string;
}

export default async function MoreHubPage({
  params,
}: MoreHubPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const t = await getTranslations("more");
  const tCommon = await getTranslations("common");
  const membershipState = await loadPageMembership();

  if (membershipState.status === "error") {
    return (
      <SetupErrorPanel
        title={t("loadErrorTitle")}
        description={t("loadErrorConnection")}
      />
    );
  }

  if (membershipState.status !== "ready") {
    return (
      <SetupErrorPanel
        title={t("loadErrorTitle")}
        description={t("loadErrorMembership")}
      />
    );
  }

  const isAdmin = membershipState.membership.membershipRole === "admin";

  const links: MoreLink[] = [
    {
      href: `/${locale}/more/ledger`,
      label: t("ledger"),
      description: t("ledgerDescription"),
    },
    {
      href: `/${locale}/more/reports`,
      label: t("reports"),
      description: t("reportsDescription"),
    },
    {
      href: `/${locale}/more/reconciliation`,
      label: t("reconciliation"),
      description: t("reconciliationDescription"),
    },
    {
      href: `/${locale}/more/settings`,
      label: t("settings"),
      description: t("settingsDescription"),
    },
  ];

  if (isAdmin) {
    links.push(
      {
        href: `/${locale}/more/other-money`,
        label: t("otherMoney"),
        description: t("otherMoneyDescription"),
      },
      {
        href: `/${locale}/more/cutover`,
        label: t("cutover"),
        description: t("cutoverDescription"),
      },
      {
        href: `/${locale}/more/users`,
        label: t("users"),
        description: t("usersDescription"),
      },
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-6 sm:py-8">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={<LocaleToggle locale={locale} />}
        breadcrumb={
          <p className="text-sm font-medium text-emerald-800">
            <Link href={`/${locale}/home`} className="hover:underline">
              {tCommon("home")}
            </Link>
            <span className="mx-2 text-slate-400">
              {tCommon("breadcrumbSeparator")}
            </span>
            {t("title")}
          </p>
        }
      />

      <InstallApp />

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          {t("language")}
        </h2>
        <LocaleToggle locale={locale} />
      </section>

      <ul className="space-y-3">
        {links.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex min-h-11 items-center justify-between rounded-3xl border border-slate-200 bg-white px-5 py-4 hover:border-emerald-300"
            >
              <div>
                <p className="font-semibold text-slate-950">{item.label}</p>
                <p className="text-sm text-slate-600">{item.description}</p>
              </div>
              <span className="text-emerald-800" aria-hidden>
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <SignOutButton locale={locale} />
    </main>
  );
}
