import { describe, expect, it } from "vitest";
import {
  extractRpcErrorCode,
  mapRpcErrorToActionFailure,
} from "./map-rpc-error";
import type { UUID } from "@/types/domain";

describe("mapRpcErrorToActionFailure", () => {
  const requestId = "11111111-1111-4111-8111-111111111111" as UUID;

  it("maps stable business codes from Postgres messages", () => {
    expect(extractRpcErrorCode("INSUFFICIENT_CASH")).toBe("INSUFFICIENT_CASH");
    expect(
      mapRpcErrorToActionFailure(requestId, "P0001: FUTURE_DATE"),
    ).toMatchObject({
      ok: false,
      error: { code: "FUTURE_DATE", retryable: false },
    });
  });

  it("treats unknown messages as retryable internal errors", () => {
    expect(
      mapRpcErrorToActionFailure(requestId, "relation does not exist"),
    ).toMatchObject({
      ok: false,
      error: { code: "INTERNAL_ERROR", retryable: true },
    });
  });
});
