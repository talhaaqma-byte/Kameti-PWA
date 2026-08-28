"use client";

import type { ReactElement } from "react";
import { useTranslations } from "next-intl";
import { LtrIsolate } from "@/components/i18n/LtrIsolate";
import { formatPkr } from "@/lib/money/pkr";
import type { CurrentCashRead } from "@/lib/data/reads/home";
import type { PkrNonnegativeString, SupportedLocale } from "@/types/domain";

interface CurrentCashCardProps {
  cash: CurrentCashRead | null;
  groupActive: boolean;
  locale?: SupportedLocale;
}

export function CurrentCashCard({
  cash,
  groupActive,
  locale = "en",
}: CurrentCashCardProps): ReactElement {
  const t = useTranslations("home");

  return (
    <section
      className="rounded-3xl bg-emerald-800 p-6 text-white shadow-lg shadow-emerald-950/10"
      aria-labelledby="cash-heading"
    >
      <h2 id="cash-heading" className="text-sm font-medium text-emerald-100">
        {t("cashHeading")}
      </h2>
      {!groupActive ? (
        <p className="mt-3 text-2xl font-semibold">{t("cashAfterCutover")}</p>
      ) : cash ? (
        <>
          <p className="mt-3 text-3xl font-semibold tracking-tight">
            <LtrIsolate>
              {formatPkr(cash.cashPkr as PkrNonnegativeString, locale)}
            </LtrIsolate>
          </p>
          <p className="mt-2 text-sm text-emerald-100">{t("cashLedgerHint")}</p>
        </>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-2xl font-semibold">{t("cashUnavailable")}</p>
          <p className="text-sm text-emerald-100">{t("cashRefreshHint")}</p>
        </div>
      )}
    </section>
  );
}
