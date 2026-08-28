import { describe, expect, it } from "vitest";
import { calculateCycleObligationPkr } from "./obligation";

describe("obligation domain", () => {
  it("calculates fixed monthly obligation as daily rate times 30", () => {
    expect(calculateCycleObligationPkr("60")).toBe("1800");
    expect(calculateCycleObligationPkr("1000")).toBe("30000");
  });
});
