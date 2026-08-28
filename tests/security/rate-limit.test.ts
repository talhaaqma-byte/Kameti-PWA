import { afterEach, describe, expect, it } from "vitest";
import {
  buildRateLimitKey,
  checkRateLimit,
  enforceRateLimit,
  resetRateLimitStore,
} from "@/lib/security/rate-limit";
import type { UUID } from "@/types/domain";

const REQUEST_ID = "00000000-0000-4000-8000-000000000001" as UUID;

describe("rate limit", () => {
  afterEach(() => {
    resetRateLimitStore();
  });

  it("allows requests under the limit and returns retryAfter when denied", () => {
    const base = 1_000_000;
    const policy = { maxRequests: 3, windowMs: 1_000 };

    expect(
      checkRateLimit({
        operation: "financial_write",
        actorId: "user-a",
        groupId: "group-a",
        nowMs: base,
        policy,
      }).allowed,
    ).toBe(true);
    expect(
      checkRateLimit({
        operation: "financial_write",
        actorId: "user-a",
        groupId: "group-a",
        nowMs: base + 10,
        policy,
      }).allowed,
    ).toBe(true);
    expect(
      checkRateLimit({
        operation: "financial_write",
        actorId: "user-a",
        groupId: "group-a",
        nowMs: base + 20,
        policy,
      }).allowed,
    ).toBe(true);

    const denied = checkRateLimit({
      operation: "financial_write",
      actorId: "user-a",
      groupId: "group-a",
      nowMs: base + 30,
      policy,
    });
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("enforces burst ceiling before sustained window fills", () => {
    const base = 2_000_000;
    const policy = {
      maxRequests: 30,
      windowMs: 60_000,
      burstMax: 2,
      burstWindowMs: 5_000,
    };

    expect(
      checkRateLimit({
        operation: "financial_write",
        actorId: "user-b",
        groupId: "group-b",
        nowMs: base,
        policy,
      }).allowed,
    ).toBe(true);
    expect(
      checkRateLimit({
        operation: "financial_write",
        actorId: "user-b",
        groupId: "group-b",
        nowMs: base + 1,
        policy,
      }).allowed,
    ).toBe(true);

    const denied = checkRateLimit({
      operation: "financial_write",
      actorId: "user-b",
      groupId: "group-b",
      nowMs: base + 2,
      policy,
    });
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("falls back to IP key and maps enforceRateLimit to RATE_LIMITED", () => {
    expect(
      buildRateLimitKey({
        operation: "invitation",
        actorId: "anonymous",
        ip: "203.0.113.9",
      }),
    ).toBe("invitation|ip:203.0.113.9");

    const policy = { maxRequests: 1, windowMs: 60_000 };
    expect(
      checkRateLimit({
        operation: "invitation",
        actorId: "anonymous",
        ip: "203.0.113.9",
        nowMs: 3_000_000,
        policy,
      }).allowed,
    ).toBe(true);

    const failure = enforceRateLimit({
      operation: "invitation",
      actorId: "anonymous",
      ip: "203.0.113.9",
      nowMs: 3_000_001,
      policy,
      requestId: REQUEST_ID,
    });
    expect(failure?.ok).toBe(false);
    if (failure && !failure.ok) {
      expect(failure.error.code).toBe("RATE_LIMITED");
      expect(failure.error.retryable).toBe(true);
    }
  });
});
