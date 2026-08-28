import { describe, expect, it } from "vitest";
import {
  businessDateSchema,
  commandMetaSchema,
  pkrStringSchema,
  uuidSchema,
} from "./common";

describe("common schemas", () => {
  it("accepts canonical UUID and business date values", () => {
    expect(
      uuidSchema.parse("AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"),
    ).toBe("AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA");
    expect(businessDateSchema.parse("2026-02-28")).toBe("2026-02-28");
  });

  it("rejects impossible calendar dates and non-positive PKR", () => {
    expect(businessDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(pkrStringSchema.safeParse("0").success).toBe(false);
    expect(pkrStringSchema.safeParse("2500").success).toBe(true);
  });

  it("requires strict command meta", () => {
    expect(
      commandMetaSchema.safeParse({
        groupId: "11111111-1111-4111-8111-111111111111",
        idempotencyKey: "22222222-2222-4222-8222-222222222222",
        extra: true,
      }).success,
    ).toBe(false);
  });
});
