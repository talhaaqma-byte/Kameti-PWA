import { notFound } from "next/navigation";
import { isSupportedLocale } from "@/config/locales";
import type { SupportedLocale } from "@/types/domain";

export async function resolveLocale(
  params: Promise<{ locale: string }>,
): Promise<SupportedLocale> {
  let locale: string;
  try {
    ({ locale } = await params);
  } catch (error: unknown) {
    console.error("Locale resolution failed.", error);
    notFound();
  }

  if (!isSupportedLocale(locale)) {
    notFound();
  }

  return locale;
}
