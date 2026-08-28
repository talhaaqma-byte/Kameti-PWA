import { getRequestConfig } from "next-intl/server";
import { defaultLocale, locales } from "@/i18n/config";
import type { SupportedLocale } from "@/types/domain";

function isAppLocale(value: string): value is SupportedLocale {
  return (locales as readonly string[]).includes(value);
}

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = defaultLocale;

  try {
    const resolved = await requestLocale;
    if (resolved && isAppLocale(resolved)) {
      locale = resolved;
    }
  } catch (error: unknown) {
    console.error("Failed to resolve request locale for i18n.", error);
  }

  const messages = (await import(`../messages/${locale}.json`)).default as Record<
    string,
    unknown
  >;

  return {
    locale,
    messages,
  };
});
