import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactElement } from "react";
import {
  SetupErrorPanel,
  SetupForbiddenPanel,
  SetupPageShell,
  SetupReadOnlyNotice,
} from "@/components/setup/SetupPageShell";
import { GroupSettingsPanel } from "@/components/settings/GroupSettingsPanel";
import { LocaleToggle } from "@/components/shell/LocaleToggle";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getGroupSetup } from "@/lib/data/reads/setup";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface SettingsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function SettingsPage({
  params,
}: SettingsPageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const t = await getTranslations("settings");
  const tMore = await getTranslations("more");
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
      <SetupForbiddenPanel
        locale={locale}
        title={t("unavailableTitle")}
        description={t("unavailableDescription")}
      />
    );
  }

  const group = await getGroupSetup(membershipState.membership.groupId);
  if (!group) {
    return (
      <SetupErrorPanel
        title={t("loadErrorTitle")}
        description={t("groupUnavailable")}
      />
    );
  }

  const { membership } = membershipState;

  return (
    <SetupPageShell
      locale={locale}
      title={t("title")}
      description={t("description")}
      breadcrumb={
        <p className="text-sm font-medium text-emerald-800">
          <Link href={`/${locale}/home`} className="hover:underline">
            {tCommon("home")}
          </Link>
          <span className="mx-2 text-slate-400">
            {tCommon("breadcrumbSeparator")}
          </span>
          <Link href={`/${locale}/more`} className="hover:underline">
            {tMore("title")}
          </Link>
          <span className="mx-2 text-slate-400">
            {tCommon("breadcrumbSeparator")}
          </span>
          {t("title")}
        </p>
      }
    >
      {membership.membershipRole === "operator" ? <SetupReadOnlyNotice /> : null}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-950">
          {t("languageHeading")}
        </h2>
        <p className="text-sm text-slate-600">{t("languageHint")}</p>
        <LocaleToggle locale={locale} />
      </section>
      <GroupSettingsPanel group={group} role={membership.membershipRole} />
    </SetupPageShell>
  );
}
