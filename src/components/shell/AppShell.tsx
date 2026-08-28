import { getTranslations } from "next-intl/server";
import type { ReactElement, ReactNode } from "react";
import type { MembershipRole } from "@/lib/auth/page-membership";
import type { SupportedLocale } from "@/types/domain";
import { LocaleToggle } from "./LocaleToggle";
import { PrimaryNavigation } from "./PrimaryNavigation";

interface AppShellProps {
  locale: SupportedLocale;
  groupName: string;
  role: MembershipRole;
  children: ReactNode;
}

export async function AppShell({
  locale,
  groupName,
  role,
  children,
}: AppShellProps): Promise<ReactElement> {
  const t = await getTranslations("common");
  const roleText =
    role === "admin" ? t("roleAdmin") : t("roleOperator");

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[248px] border-e border-slate-200 bg-white md:flex md:flex-col">
        <div className="border-b border-slate-200 px-4 py-4">
          <p className="truncate text-base font-semibold text-emerald-800">
            {groupName}
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {roleText}
          </p>
          <div className="mt-3">
            <LocaleToggle locale={locale} />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <PrimaryNavigation locale={locale} role={role} variant="sidebar" />
        </div>
      </aside>

      <div className="md:hidden border-b border-slate-200 bg-white">
        <div className="flex min-h-14 items-center justify-between gap-3 px-4">
          <p className="truncate font-semibold text-emerald-800">{groupName}</p>
          <div className="flex shrink-0 items-center gap-2">
            <LocaleToggle locale={locale} />
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">
              {roleText}
            </span>
          </div>
        </div>
      </div>

      <main className="pb-24 md:pb-8 md:ps-[248px]">{children}</main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white md:hidden">
        <PrimaryNavigation locale={locale} role={role} variant="bottom" />
      </div>
    </div>
  );
}
