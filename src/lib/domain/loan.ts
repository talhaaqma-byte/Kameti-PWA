export function calculateLoanOutstanding(
  principalPkr: string,
  repaidPkr: string,
): string {
  const outstanding = BigInt(principalPkr) - BigInt(repaidPkr);
  return outstanding > 0n ? outstanding.toString() : "0";
}

export function validateRepaymentPreview(
  amountPkr: string,
  outstandingPkr: string,
): { ok: true } | { ok: false; code: "REPAYMENT_EXCEEDS_OUTSTANDING" } {
  if (BigInt(amountPkr) > BigInt(outstandingPkr)) {
    return { ok: false, code: "REPAYMENT_EXCEEDS_OUTSTANDING" };
  }
  return { ok: true };
}
