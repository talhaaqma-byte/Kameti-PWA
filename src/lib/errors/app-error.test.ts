import {
  isUnknownOutcome,
  mapServerError,
  toSafeMessageKey,
  type AppError,
} from "./app-error";

describe("application errors", () => {
  it("maps approved business codes without exposing server messages", () => {
    const result = mapServerError({
      code: "INSUFFICIENT_CASH",
      message: 'relation "ledger_entries" failed',
      field: "amountPkr",
    });

    expect(result).toEqual({
      code: "INSUFFICIENT_CASH",
      messageKey: "errors.insufficient_cash",
      field: "amountPkr",
      retryable: true,
    });
  });

  it("maps unknown values to a safe internal error", () => {
    expect(mapServerError(new Error("secret database detail"))).toEqual({
      code: "INTERNAL_ERROR",
      messageKey: "errors.internal_error",
      retryable: true,
    });
  });

  it("maps fetch failures to a retryable network error", () => {
    expect(mapServerError(new TypeError("Failed to fetch")).code).toBe(
      "NETWORK_ERROR",
    );
  });

  it("identifies unknown mutation outcomes explicitly", () => {
    const error: AppError = {
      code: "UNKNOWN_OUTCOME",
      messageKey: toSafeMessageKey("UNKNOWN_OUTCOME"),
      retryable: true,
    };

    expect(isUnknownOutcome(error)).toBe(true);
  });
});
