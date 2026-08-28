import type { PkrNonnegativeString } from "@/types/domain";

export function calculateClosingCash(
  openingCashPkr: PkrNonnegativeString,
  periodIncomingPkr: PkrNonnegativeString,
  periodOutgoingPkr: PkrNonnegativeString,
): PkrNonnegativeString {
  const closing =
    BigInt(openingCashPkr) +
    BigInt(periodIncomingPkr) -
    BigInt(periodOutgoingPkr);
  if (closing < BigInt(0)) {
    throw new RangeError("Closing cash cannot be negative.");
  }
  return closing.toString() as PkrNonnegativeString;
}

export function calculateDifference(
  leftPkr: PkrNonnegativeString,
  rightPkr: PkrNonnegativeString,
): PkrNonnegativeString {
  const difference = BigInt(leftPkr) - BigInt(rightPkr);
  if (difference < BigInt(0)) {
    throw new RangeError("Difference cannot be negative.");
  }
  return difference.toString() as PkrNonnegativeString;
}

export function isExactlyReconciled(differencePkr: PkrNonnegativeString): boolean {
  return differencePkr === "0";
}

export function verifyAccountingEquation(
  incomingPkr: PkrNonnegativeString,
  outgoingPkr: PkrNonnegativeString,
  cashPkr: PkrNonnegativeString,
): boolean {
  return BigInt(incomingPkr) - BigInt(outgoingPkr) === BigInt(cashPkr);
}
