import { afterEach, describe, expect, it, vi } from "vitest";
import {
  hashIdentifier,
  logError,
  redactError,
  redactSensitiveText,
} from "@/lib/logging/logger";

describe("logger redaction", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redacts emails, phones, JWTs, long hex/base64, and cookie material", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature";
    const raw = `user alice@example.com phone +92 300 1234567 token ${jwt} hex deadbeefdeadbeefdeadbeefdeadbeef cookie: session=abc123`;
    const redacted = redactSensitiveText(raw);

    expect(redacted).not.toContain("alice@example.com");
    expect(redacted).toContain("[REDACTED_EMAIL]");
    expect(redacted).toContain("[REDACTED_PHONE]");
    expect(redacted).toContain("[REDACTED_JWT]");
    expect(redacted).toContain("[REDACTED_HEX]");
    expect(redacted).toContain("[REDACTED_SECRET]");
  });

  it("redactError keeps name and strips sensitive message content", () => {
    const result = redactError(
      new TypeError("Failed for bob@kameti.test with Authorization: Bearer abc"),
    );
    expect(result.name).toBe("TypeError");
    expect(result.message).not.toContain("bob@kameti.test");
    expect(result.message).toContain("[REDACTED_EMAIL]");
    expect(result.message).toContain("[REDACTED_SECRET]");
  });

  it("emits JSON lines with hashed actor/group and never raw ids", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const actorId = "11111111-1111-4111-8111-111111111111";
    const groupId = "22222222-2222-4222-8222-222222222222";

    logError({
      requestId: "req-1",
      operation: "test_op",
      code: "INTERNAL_ERROR",
      durationMs: 12,
      actorId,
      groupId,
      message: "boom for leak@example.com",
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<
      string,
      unknown
    >;
    expect(payload.level).toBe("error");
    expect(payload.actorHash).toBe(hashIdentifier(actorId));
    expect(payload.groupHash).toBe(hashIdentifier(groupId));
    expect(payload.actorHash).not.toBe(actorId);
    expect(String(payload.message)).not.toContain("leak@example.com");
    expect(payload).not.toHaveProperty("actorId");
    expect(payload).not.toHaveProperty("groupId");
  });
});
