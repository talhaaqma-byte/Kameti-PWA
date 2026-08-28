import { describe, expect, it } from "vitest";
import {
  activePrimaryNavId,
  isPrimaryNavActive,
  localeHref,
  PRIMARY_NAV,
} from "./navigation";

describe("navigation config", () => {
  it("defines exactly five primary destinations", () => {
    expect(PRIMARY_NAV).toHaveLength(5);
    expect(PRIMARY_NAV.map((item) => item.id)).toEqual([
      "home",
      "people",
      "kameti",
      "loans",
      "more",
    ]);
  });

  it("builds locale-prefixed hrefs", () => {
    expect(localeHref("en", "/home")).toBe("/en/home");
    expect(localeHref("ur", "people")).toBe("/ur/people");
  });

  it.each([
    ["/en/home", "home"],
    ["/ur/people", "people"],
    ["/en/people/abc/shares", "people"],
    ["/en/kameti", "kameti"],
    ["/en/kameti/cycles/1/collection", "kameti"],
    ["/ur/loans/loan-id", "loans"],
    ["/en/more", "more"],
    ["/en/more/ledger", "more"],
    ["/en/login", null],
    ["/", null],
  ] as const)("detects active section for %s", (pathname, expected) => {
    expect(activePrimaryNavId(pathname)).toBe(expected);
  });

  it("checks whether a nav id is active", () => {
    expect(isPrimaryNavActive("/en/more/settings", "more")).toBe(true);
    expect(isPrimaryNavActive("/en/more/settings", "home")).toBe(false);
  });
});
