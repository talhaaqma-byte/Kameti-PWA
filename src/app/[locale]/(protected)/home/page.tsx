import { getTranslations } from "next-intl/server";
import type { ReactElement } from "react";
import { ContributionRecorder } from "@/components/home/ContributionRecorder";
import { CurrentCashCard } from "@/components/home/CurrentCashCard";
import { TodayActivityList } from "@/components/home/TodayActivityList";
import { SetupErrorPanel } from "@/components/setup/SetupPageShell";
import { loadPageMembership } from "@/lib/auth/page-membership";
import { getCurrentCash, getTodayActivity } from "@/lib/data/reads/home";
import { getParticipants } from "@/lib/data/reads/setup";
import { karachiToday } from "@/lib/dates/business-date";
import { resolveLocale } from "@/lib/i18n/resolve-locale";

interface HomePageProps {
  params: Promise<{ locale: string }>;
}

export default async function HomePage({
  params,
}: HomePageProps): Promise<ReactElement> {
  const locale = await resolveLocale(params);
  const t = await getTranslations("home");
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

  const { membership } = membershipState;
  const groupActive = membership.groupStatus === "active";
  const today = karachiToday();

  const [cash, activity, participants] = await Promise.all([
    groupActive ? getCurrentCash(membership.groupId) : Promise.resolve(null),
    groupActive
      ? getTodayActivity(membership.groupId, today)
      : Promise.resolve([]),
    getParticipants(membership.groupId),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:py-8">
      <ContributionRecorder
        groupId={membership.groupId}
        participants={participants}
        groupActive={groupActive}
      />

      <CurrentCashCard
        cash={cash}
        groupActive={groupActive}
        locale={locale}
      />

      <TodayActivityList items={activity} locale={locale} />
    </main>
  );
}
