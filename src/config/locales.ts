import type { SupportedLocale } from "@/types/domain";

export const SUPPORTED_LOCALES = ["en", "ur"] as const;
export const DEFAULT_LOCALE: SupportedLocale = "en";

export function isSupportedLocale(
  value: string,
): value is SupportedLocale {
  return SUPPORTED_LOCALES.includes(value as SupportedLocale);
}

export function localeDirection(
  locale: SupportedLocale,
): "ltr" | "rtl" {
  return locale === "ur" ? "rtl" : "ltr";
}
