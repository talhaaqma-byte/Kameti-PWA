import {
  addPkr,
  comparePkr,
  formatPkr,
  parseNonnegativePkr,
  parsePkr,
  subtractPkr,
  sumPkr,
} from "./pkr";

describe("PKR money utilities", () => {
  it("parses canonical whole-rupee values", () => {
    expect(parsePkr("2500")).toBe("2500");
    expect(parseNonnegativePkr("0")).toBe("0");
  });

  it.each(["", "0", "-1", "1.5", "01", "PKR 1"])(
    "rejects an invalid positive amount: %s",
    (value) => {
      expect(() => parsePkr(value)).toThrow(TypeError);
    },
  );

  it("rejects values outside PostgreSQL bigint", () => {
    expect(() => parsePkr("9223372036854775808")).toThrow(RangeError);
  });

  it("calculates without floating-point arithmetic", () => {
    const thousand = parsePkr("1000");
    const fiveHundred = parsePkr("500");

    expect(addPkr(thousand, fiveHundred)).toBe("1500");
    expect(subtractPkr(thousand, fiveHundred)).toBe("500");
    expect(sumPkr([thousand, fiveHundred])).toBe("1500");
    expect(comparePkr(thousand, fiveHundred)).toBe(1);
  });

  it("blocks a negative subtraction", () => {
    expect(() => subtractPkr(parsePkr("1"), parsePkr("2"))).toThrow(
      RangeError,
    );
  });

  it("formats English and Urdu with western financial digits", () => {
    const amount = parsePkr("1234567");

    expect(formatPkr(amount, "en")).toBe("PKR 1,234,567");
    expect(formatPkr(amount, "ur")).toContain("1,234,567");
  });
});
