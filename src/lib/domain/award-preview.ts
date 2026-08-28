export function sumSelectedShareRates(dailyRatesPkr: string[]): string {
  let total = 0n;
  for (const rate of dailyRatesPkr) {
    total += BigInt(rate);
  }
  return total.toString();
}

export function calculateRemainingEntitlement(
  entitlementPkr: string,
  paidPkr: string,
): string {
  const remaining = BigInt(entitlementPkr) - BigInt(paidPkr);
  return remaining > 0n ? remaining.toString() : "0";
}

export function ratesMatchFullShare(
  selectedDailyRatesPkr: string[],
  fullShareDailyPkr: string,
): boolean {
  return sumSelectedShareRates(selectedDailyRatesPkr) === fullShareDailyPkr;
}
