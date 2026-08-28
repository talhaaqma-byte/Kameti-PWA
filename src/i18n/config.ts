import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  localeDirection,
} from "@/config/locales";
import type { SupportedLocale } from "@/types/domain";

export const locales = SUPPORTED_LOCALES;
export const defaultLocale = DEFAULT_LOCALE;
/** Always prefix locale in the URL (`/en/...`, `/ur/...`). */
export const localePrefix = "always" as const;

export { localeDirection, SUPPORTED_LOCALES, DEFAULT_LOCALE };

export type AppLocale = SupportedLocale;
