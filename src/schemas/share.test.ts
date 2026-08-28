import { describe, expect, it } from "vitest";
import {
  addSharePositionSchema,
  schedulePositionRateSchema,
  transferSharePositionSchema,
} from "./share";

describe("share schemas", () => {
  const baseMeta = {
    groupId: "11111111-1111-4111-8111-111111111111",
    idempotencyKey: "22222222-2222-4222-8222-222222222222",
  };

  it("accepts add share position payload", () => {
    expect(
      addSharePositionSchema.parse({
        ...baseMeta,
        participantId: "33333333-3333-4333-8333-333333333333",
        positionCode: "S-01",
        dailyRatePkr: "100",
        startsCycleNo: 1,
        reason: "Initial position",
      }),
    ).toMatchObject({ positionCode: "S-01" });
  });

  it("accepts rate schedule and transfer payloads", () => {
    expect(
      schedulePositionRateSchema.safeParse({
        ...baseMeta,
        positionId: "44444444-4444-4444-8444-444444444444",
        newDailyRatePkr: "150",
        effectiveCycleNo: 2,
        reason: "Increase",
      }).success,
    ).toBe(true);
    expect(
      transferSharePositionSchema.safeParse({
        ...baseMeta,
        positionId: "44444444-4444-4444-8444-444444444444",
        toParticipantId: "55555555-5555-4555-8555-555555555555",
        effectiveCycleNo: 3,
        reason: "Transfer",
      }).success,
    ).toBe(true);
  });

  it("rejects non-positive PKR rates", () => {
    expect(
      addSharePositionSchema.safeParse({
        ...baseMeta,
        participantId: "33333333-3333-4333-8333-333333333333",
        positionCode: "S-01",
        dailyRatePkr: "0",
        startsCycleNo: 1,
        reason: "Invalid",
      }).success,
    ).toBe(false);
  });
});
