import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import type { ReactElement, ReactNode } from "react";
import { OfflineBanner } from "@/components/feedback/OfflineBanner";
import { DocumentLocaleEffects } from "@/components/i18n/DocumentLocaleEffects";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";
import {
  isSupportedLocale,
  localeDirection,
} from "@/config/locales";
import { ConnectivityProvider } from "@/providers/ConnectivityProvider";

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export function generateStaticParams(): Array<{ locale: string }> {
  return [{ locale: "en" }, { locale: "ur" }];
}

export default async function LocaleLayout({
  children,
  params,
}: LocaleLayoutProps): Promise<ReactElement> {
  let locale: string;
  try {
    ({ locale } = await params);
  } catch (error: unknown) {
    console.error("Locale parameters could not be resolved.", error);
    notFound();
  }

  if (!isSupportedLocale(locale)) {
    notFound();
  }

  setRequestLocale(locale);

  let messages: Awaited<ReturnType<typeof getMessages>>;
  try {
    messages = await getMessages();
  } catch (error: unknown) {
    console.error("Failed to load locale messages.", error);
    notFound();
  }

  const direction = localeDirection(locale);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <DocumentLocaleEffects locale={locale} />
      <ConnectivityProvider>
        <ServiceWorkerRegistrar />
        <OfflineBanner />
        <div
          lang={locale}
          dir={direction}
          data-locale={locale}
          className={`min-h-screen ${locale === "ur" ? "font-urdu" : ""}`}
        >
          {children}
        </div>
      </ConnectivityProvider>
    </NextIntlClientProvider>
  );
}
