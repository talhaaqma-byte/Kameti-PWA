"use client";

import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { useOnline } from "@/providers/ConnectivityProvider";

export function OfflineBanner(): ReactElement | null {
  const online = useOnline();
  const t = useTranslations("pwa");
  const tA11y = useTranslations("accessibility");

  if (online) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={tA11y("offlineStatus")}
      className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950"
    >
      {t("offlineBanner")}
    </div>
  );
}
