import type {
  PkrNonnegativeString,
  PkrString,
  SupportedLocale,
} from "@/types/domain";

const POSITIVE_PKR_PATTERN = /^[1-9]\d*$/;
const NONNEGATIVE_PKR_PATTERN = /^(0|[1-9]\d*)$/;
const MAX_PKR = BigInt("9223372036854775807");

type PkrValue = PkrString | PkrNonnegativeString;

function assertWithinDatabaseRange(value: bigint): void {
  if (value > MAX_PKR) {
    throw new RangeError("PKR amount exceeds the supported database range.");
  }
}

function toNonnegativePkrString(value: bigint): PkrNonnegativeString {
  assertNonNegativePkr(value);
  assertWithinDatabaseRange(value);
  return value.toString() as PkrNonnegativeString;
}

export function parsePkr(value: string): PkrString {
  if (!POSITIVE_PKR_PATTERN.test(value)) {
    throw new TypeError("PKR amount must be a positive whole-rupee string.");
  }

  const amount = BigInt(value);
  assertWithinDatabaseRange(amount);
  return value as PkrString;
}

export function parseNonnegativePkr(value: string): PkrNonnegativeString {
  if (!NONNEGATIVE_PKR_PATTERN.test(value)) {
    throw new TypeError("PKR amount must be a non-negative whole-rupee string.");
  }

  const amount = BigInt(value);
  assertWithinDatabaseRange(amount);
  return value as PkrNonnegativeString;
}

export function formatPkr(
  value: PkrValue,
  locale: SupportedLocale = "en",
): string {
  const numberLocale = locale === "ur" ? "ur-PK-u-nu-latn" : "en-PK";
  const formatted = new Intl.NumberFormat(numberLocale, {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
    useGrouping: true,
  }).format(BigInt(value));

  return `PKR ${formatted}`;
}

export function addPkr(
  left: PkrValue,
  right: PkrValue,
): PkrNonnegativeString {
  return toNonnegativePkrString(BigInt(left) + BigInt(right));
}

export function subtractPkr(
  left: PkrValue,
  right: PkrValue,
): PkrNonnegativeString {
  return toNonnegativePkrString(BigInt(left) - BigInt(right));
}

export function comparePkr(left: PkrValue, right: PkrValue): -1 | 0 | 1 {
  const leftAmount = BigInt(left);
  const rightAmount = BigInt(right);

  if (leftAmount === rightAmount) {
    return 0;
  }

  return leftAmount < rightAmount ? -1 : 1;
}

export function sumPkr(values: readonly PkrValue[]): PkrNonnegativeString {
  const total = values.reduce<bigint>(
    (current, value) => current + BigInt(value),
    BigInt(0),
  );

  return toNonnegativePkrString(total);
}

export function assertNonNegativePkr(value: bigint): asserts value is bigint {
  if (value < BigInt(0)) {
    throw new RangeError("PKR amount cannot be negative.");
  }
}
