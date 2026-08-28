import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PWA_CACHE_NAME, PWA_CACHE_VERSION } from "@/config/pwa";

describe("service worker policy", () => {
  const source = readFileSync(
    join(process.cwd(), "public", "sw.js"),
    "utf8",
  );

  it("versions CACHE_NAME and avoids background sync", () => {
    expect(source).toContain(`CACHE_VERSION = "${PWA_CACHE_VERSION}"`);
    expect(source).toContain("kameti-shell-${CACHE_VERSION}");
    expect(source).toContain('key.startsWith("kameti-shell-")');
    expect(PWA_CACHE_NAME).toBe(`kameti-shell-${PWA_CACHE_VERSION}`);
    expect(source).not.toMatch(/addEventListener\(\s*["']sync["']/);
    expect(source).toMatch(/No background sync/i);
  });

  it("excludes supabase and auth from caching", () => {
    expect(source).toMatch(/supabase/i);
    expect(source).toMatch(/\/auth/);
    expect(source).toMatch(/Never cache/i);
    expect(source).toContain("isNeverCacheRequest");
  });

  it("precaches offline fallback and icons", () => {
    expect(source).toContain("/offline.html");
    expect(source).toContain("/icons/icon-192.png");
    expect(source).toContain("network-first");
  });
});
