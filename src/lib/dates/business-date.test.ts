import {
  formatAuditTimestamp,
  formatBusinessDate,
  inclusiveDays,
  isFutureBusinessDate,
  karachiToday,
  parseBusinessDate,
} from "./business-date";

describe("Karachi business dates", () => {
  it("parses only real ISO calendar dates", () => {
    expect(parseBusinessDate("2026-02-28")).toBe("2026-02-28");
    expect(() => parseBusinessDate("2026-02-29")).toThrow(TypeError);
    expect(() => parseBusinessDate("27-08-2026")).toThrow(TypeError);
  });

  it("uses the Asia/Karachi day boundary", () => {
    expect(karachiToday(new Date("2026-08-27T18:59:59Z"))).toBe(
      "2026-08-27",
    );
    expect(karachiToday(new Date("2026-08-27T19:00:00Z"))).toBe(
      "2026-08-28",
    );
  });

  it("counts inclusive cycle dates", () => {
    expect(
      inclusiveDays(
        parseBusinessDate("2026-05-01"),
        parseBusinessDate("2026-05-31"),
      ),
    ).toBe(31);
    expect(() =>
      inclusiveDays(
        parseBusinessDate("2026-05-02"),
        parseBusinessDate("2026-05-01"),
      ),
    ).toThrow(RangeError);
  });

  it("detects future dates relative to Karachi", () => {
    const now = new Date("2026-08-27T19:00:00Z");

    expect(isFutureBusinessDate(parseBusinessDate("2026-08-29"), now)).toBe(
      true,
    );
    expect(isFutureBusinessDate(parseBusinessDate("2026-08-28"), now)).toBe(
      false,
    );
  });

  it("formats business and audit values without shifting dates", () => {
    expect(
      formatBusinessDate(parseBusinessDate("2026-08-27"), "en"),
    ).toContain("2026");
    expect(formatAuditTimestamp("2026-08-27T19:00:00Z", "en")).toContain(
      "2026",
    );
  });
});
