import type { BusinessDate, SupportedLocale } from "@/types/domain";

const BUSINESS_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MILLISECONDS_PER_DAY = 86_400_000;
const KARACHI_TIME_ZONE = "Asia/Karachi";

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function dateParts(value: string): DateParts {
  const match = BUSINESS_DATE_PATTERN.exec(value);
  if (!match) {
    throw new TypeError("Business date must use YYYY-MM-DD.");
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function toUtcDate(value: BusinessDate): Date {
  const { year, month, day } = dateParts(value);
  return new Date(Date.UTC(year, month - 1, day));
}

export function parseBusinessDate(value: string): BusinessDate {
  const { year, month, day } = dateParts(value);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new TypeError("Business date is not a valid calendar date.");
  }

  return value as BusinessDate;
}

export function karachiToday(now: Date = new Date()): BusinessDate {
  if (Number.isNaN(now.getTime())) {
    throw new TypeError("Current timestamp is invalid.");
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KARACHI_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const values = new Map(parts.map((part) => [part.type, part.value]));
  return parseBusinessDate(
    `${values.get("year")}-${values.get("month")}-${values.get("day")}`,
  );
}

export function formatBusinessDate(
  value: BusinessDate,
  locale: SupportedLocale = "en",
): string {
  const dateLocale = locale === "ur" ? "ur-PK-u-nu-latn" : "en-PK";
  return new Intl.DateTimeFormat(dateLocale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(toUtcDate(value));
}

export function formatAuditTimestamp(
  value: string | Date,
  locale: SupportedLocale = "en",
): string {
  const timestamp = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(timestamp.getTime())) {
    throw new TypeError("Audit timestamp is invalid.");
  }

  const dateLocale = locale === "ur" ? "ur-PK-u-nu-latn" : "en-PK";
  return new Intl.DateTimeFormat(dateLocale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: KARACHI_TIME_ZONE,
  }).format(timestamp);
}

export function isFutureBusinessDate(
  value: BusinessDate,
  now: Date = new Date(),
): boolean {
  return value > karachiToday(now);
}

export function inclusiveDays(
  startDate: BusinessDate,
  endDate: BusinessDate,
): number {
  const difference =
    toUtcDate(endDate).getTime() - toUtcDate(startDate).getTime();

  if (difference < 0) {
    throw new RangeError("End date cannot be before start date.");
  }

  return difference / MILLISECONDS_PER_DAY + 1;
}
