import { describe, expect, it } from "vitest";
import { localeDirection } from "@/config/locales";

describe("RTL locale direction", () => {
  it("sets rtl for ur and ltr for en", () => {
    expect(localeDirection("ur")).toBe("rtl");
    expect(localeDirection("en")).toBe("ltr");
  });
});
