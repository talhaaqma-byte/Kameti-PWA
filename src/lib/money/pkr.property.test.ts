import fc from "fast-check";
import {
  addPkr,
  parseNonnegativePkr,
  subtractPkr,
  sumPkr,
} from "./pkr";

describe("PKR arithmetic properties", () => {
  it("preserves exact addition and summation", () => {
    fc.assert(
      fc.property(
        fc.array(fc.bigInt({ min: BigInt(0), max: BigInt(1_000_000_000) }), {
          maxLength: 50,
        }),
        (values) => {
          const amounts = values.map((value) =>
            parseNonnegativePkr(value.toString()),
          );
          const expected = values.reduce(
            (total, value) => total + value,
            BigInt(0),
          );

          expect(sumPkr(amounts)).toBe(expected.toString());
        },
      ),
    );
  });

  it("addition and valid subtraction round-trip", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: BigInt(0), max: BigInt(1_000_000_000) }),
        fc.bigInt({ min: BigInt(0), max: BigInt(1_000_000_000) }),
        (left, right) => {
          const leftPkr = parseNonnegativePkr(left.toString());
          const rightPkr = parseNonnegativePkr(right.toString());
          const total = addPkr(leftPkr, rightPkr);

          expect(subtractPkr(total, rightPkr)).toBe(leftPkr);
        },
      ),
    );
  });
});
