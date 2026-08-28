"use client";

import {
  Banknote,
  CircleDollarSign,
  Home,
  MoreHorizontal,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import {
  localeHref,
  PRIMARY_NAV,
  isPrimaryNavActive,
  type PrimaryNavId,
} from "@/config/navigation";
import type { MembershipRole } from "@/lib/auth/page-membership";
import type { SupportedLocale } from "@/types/domain";

interface PrimaryNavigationProps {
  locale: SupportedLocale;
  role: MembershipRole;
  variant: "sidebar" | "bottom";
}

const NAV_ICONS: Record<PrimaryNavId, typeof Home> = {
  home: Home,
  people: Users,
  kameti: CircleDollarSign,
  loans: Banknote,
  more: MoreHorizontal,
};

export function PrimaryNavigation({
  locale,
  variant,
}: PrimaryNavigationProps): ReactElement {
  const pathname = usePathname() ?? `/${locale}/home`;
  const t = useTranslations("navigation");

  if (variant === "sidebar") {
    return (
      <nav
        aria-label={t("primary")}
        className="flex h-full flex-col gap-1 px-3 py-4"
      >
        {PRIMARY_NAV.map((item) => {
          const href = localeHref(locale, item.href);
          const active = isPrimaryNavActive(pathname, item.id);
          const Icon = NAV_ICONS[item.id];
          const label = t(item.id);

          return (
            <Link
              key={item.id}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
                active
                  ? "bg-emerald-50 text-emerald-900"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label={t("primary")}
      className="flex items-stretch justify-around gap-1 px-1 pb-[env(safe-area-inset-bottom)] pt-1"
    >
      {PRIMARY_NAV.map((item) => {
        const href = localeHref(locale, item.href);
        const active = isPrimaryNavActive(pathname, item.id);
        const Icon = NAV_ICONS[item.id];
        const label = t(item.id);

        return (
          <Link
            key={item.id}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-14 min-w-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
              active
                ? "text-emerald-800"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Icon
              className={`size-5 ${active ? "text-emerald-700" : ""}`}
              aria-hidden
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
