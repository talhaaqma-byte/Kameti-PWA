import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function flattenKeys(
  value: unknown,
  prefix = "",
): string[] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return prefix ? [prefix] : [];
  }

  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) {
    return prefix ? [prefix] : [];
  }

  return entries.flatMap(([key, nested]) => {
    const next = prefix ? `${prefix}.${key}` : key;
    if (nested !== null && typeof nested === "object" && !Array.isArray(nested)) {
      return flattenKeys(nested, next);
    }
    return [next];
  });
}

describe("message parity", () => {
  it("keeps identical deep keys in en and ur", () => {
    const root = join(process.cwd(), "src", "messages");
    const en = JSON.parse(readFileSync(join(root, "en.json"), "utf8")) as Record<
      string,
      unknown
    >;
    const ur = JSON.parse(readFileSync(join(root, "ur.json"), "utf8")) as Record<
      string,
      unknown
    >;

    const enKeys = flattenKeys(en).sort();
    const urKeys = flattenKeys(ur).sort();

    expect(enKeys).toEqual(urKeys);

    const requiredNamespaces = [
      "common",
      "navigation",
      "auth",
      "home",
      "more",
      "settings",
      "pwa",
      "errors",
      "accessibility",
    ];
    for (const ns of requiredNamespaces) {
      expect(en).toHaveProperty(ns);
      expect(ur).toHaveProperty(ns);
    }
  });
});
