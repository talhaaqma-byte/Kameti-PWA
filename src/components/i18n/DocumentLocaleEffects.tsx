"use client";

import { useEffect } from "react";
import { localeDirection } from "@/config/locales";
import type { SupportedLocale } from "@/types/domain";

interface DocumentLocaleEffectsProps {
  locale: SupportedLocale;
}

/** Syncs `<html lang>` / `dir` when the App Router locale segment changes. */
export function DocumentLocaleEffects({
  locale,
}: DocumentLocaleEffectsProps): null {
  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = localeDirection(locale);
    root.dataset.locale = locale;
  }, [locale]);

  return null;
}
