"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { LtrIsolate } from "@/components/i18n/LtrIsolate";
import { formatAuditTimestamp } from "@/lib/dates/business-date";
import { formatPkr } from "@/lib/money/pkr";
import type { TodayActivityItem } from "@/lib/data/reads/home";
import type { PkrNonnegativeString, SupportedLocale } from "@/types/domain";

interface TodayActivityListProps {
  items: TodayActivityItem[];
  locale: SupportedLocale;
}

function kindLabel(kind: string): string {
  return kind.replaceAll("_", " ");
}

export function TodayActivityList({
  items,
  locale,
}: TodayActivityListProps): ReactElement {
  const t = useTranslations("home");

  return (
    <section
      className="rounded-3xl border border-slate-200 bg-white p-6"
      aria-labelledby="today-heading"
    >
      <h2 id="today-heading" className="text-xl font-semibold text-slate-950">
        {t("todayActivity")}
      </h2>
      {items.length === 0 ? (
        <p className="mt-3 text-sm leading-6 text-slate-600">{t("todayEmpty")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.entryId}>
              <Link
                href={`/${locale}/more/ledger/${item.entryId}`}
                className="flex min-h-11 items-start justify-between gap-3 py-3 text-sm hover:bg-slate-50"
              >
                <div>
                  <p className="font-medium capitalize text-slate-950">
                    {kindLabel(item.kind)}
                  </p>
                  <p className="text-slate-600">{item.description}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    <LtrIsolate>
                      {formatAuditTimestamp(item.createdAt, locale)}
                    </LtrIsolate>
                  </p>
                </div>
                <p
                  className={`shrink-0 font-semibold ${
                    item.direction === "in"
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  <LtrIsolate>
                    {item.direction === "in" ? "+" : "−"}
                    {formatPkr(item.amountPkr as PkrNonnegativeString, locale)}
                  </LtrIsolate>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
