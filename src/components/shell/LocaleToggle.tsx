"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import type { SupportedLocale } from "@/types/domain";

interface LocaleToggleProps {
  locale: SupportedLocale;
}

function swapLocalePath(pathname: string, nextLocale: SupportedLocale): string {
  const segments = pathname.split("/");
  if (segments.length >= 2 && (segments[1] === "en" || segments[1] === "ur")) {
    segments[1] = nextLocale;
    const next = segments.join("/");
    return next.length > 0 ? next : `/${nextLocale}/home`;
  }
  return `/${nextLocale}/home`;
}

export function LocaleToggle({ locale }: LocaleToggleProps): ReactElement {
  const pathname = usePathname() ?? `/${locale}/home`;
  const t = useTranslations("accessibility");
  const nextLocale: SupportedLocale = locale === "en" ? "ur" : "en";
  const href = swapLocalePath(pathname, nextLocale);
  const label =
    nextLocale === "en"
      ? t("languageSwitchToEnglish")
      : t("languageSwitchToUrdu");

  return (
    <Link
      href={href}
      hrefLang={nextLocale}
      lang={nextLocale}
      className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:border-emerald-300 hover:text-emerald-900"
      aria-label={label}
    >
      {nextLocale === "en" ? "English" : "اردو"}
    </Link>
  );
}
