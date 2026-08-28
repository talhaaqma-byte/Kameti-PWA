import { describe, expect, it } from "vitest";
import type { PkrNonnegativeString } from "@/types/domain";
import {
  calculateClosingCash,
  calculateDifference,
  isExactlyReconciled,
  verifyAccountingEquation,
} from "./reconciliation";

function pkr(value: string): PkrNonnegativeString {
  return value as PkrNonnegativeString;
}

describe("reconciliation domain", () => {
  it("calculates closing cash from opening and period movement", () => {
    expect(calculateClosingCash(pkr("1000"), pkr("500"), pkr("200"))).toBe(
      "1300",
    );
  });

  it("detects exact reconciliation", () => {
    expect(isExactlyReconciled(pkr("0"))).toBe(true);
    expect(isExactlyReconciled(pkr("1"))).toBe(false);
  });

  it("verifies incoming equals outgoing plus cash", () => {
    expect(
      verifyAccountingEquation(pkr("5000"), pkr("1500"), pkr("3500")),
    ).toBe(true);
    expect(
      verifyAccountingEquation(pkr("5000"), pkr("1500"), pkr("3400")),
    ).toBe(false);
  });

  it("calculates non-negative differences", () => {
    expect(calculateDifference(pkr("1300"), pkr("1300"))).toBe("0");
  });
});
