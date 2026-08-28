import { describe, expect, it } from "vitest";
import {
  activateCycleSchema,
  closeCycleSchema,
  createCycleSchema,
} from "./cycle";

describe("cycle schemas", () => {
  const baseMeta = {
    groupId: "11111111-1111-4111-8111-111111111111",
    idempotencyKey: "22222222-2222-4222-8222-222222222222",
  };

  it("accepts a valid create cycle payload", () => {
    expect(
      createCycleSchema.parse({
        ...baseMeta,
        cycleNo: 1,
        startDate: "2026-01-01",
        endDate: "2026-01-30",
      }),
    ).toMatchObject({ cycleNo: 1 });
  });

  it("rejects end date before start date", () => {
    expect(
      createCycleSchema.safeParse({
        ...baseMeta,
        cycleNo: 1,
        startDate: "2026-02-01",
        endDate: "2026-01-30",
      }).success,
    ).toBe(false);
  });

  it("requires cycle id for activate and close", () => {
    expect(
      activateCycleSchema.safeParse({
        ...baseMeta,
        cycleId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(true);
    expect(
      closeCycleSchema.safeParse({
        ...baseMeta,
        cycleId: "33333333-3333-4333-8333-333333333333",
        closedOn: "2026-01-30",
      }).success,
    ).toBe(true);
  });
});
