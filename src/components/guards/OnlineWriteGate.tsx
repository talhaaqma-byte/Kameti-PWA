"use client";

import { useTranslations } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { useOnline } from "@/providers/ConnectivityProvider";

interface OnlineWriteGateProps {
  children: ReactNode;
}

/**
 * Disables nested form controls while offline and explains why writes are blocked.
 */
export function OnlineWriteGate({
  children,
}: OnlineWriteGateProps): ReactElement {
  const online = useOnline();
  const t = useTranslations("pwa");

  return (
    <div className="space-y-2">
      {!online ? (
        <p className="text-sm font-medium text-amber-900" role="status">
          {t("offlineWriteBlocked")}
        </p>
      ) : null}
      <fieldset
        disabled={!online}
        className="min-w-0 space-y-0 border-0 p-0 disabled:opacity-60"
      >
        {children}
      </fieldset>
    </div>
  );
}
