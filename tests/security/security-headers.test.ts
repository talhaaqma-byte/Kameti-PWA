import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "@/config/security-headers";

describe("security headers", () => {
  it("includes nosniff and frame-ancestors none without unsafe-eval", () => {
    const headers = buildSecurityHeaders({ enableHsts: false });
    const byKey = Object.fromEntries(
      headers.map((header) => [header.key, header.value]),
    );

    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(byKey["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(byKey["X-Frame-Options"]).toBe("DENY");
    expect(byKey["Strict-Transport-Security"]).toBeUndefined();

    const csp = byKey["Content-Security-Policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("https://*.supabase.co");
  });

  it("emits HSTS only when enabled and appends extra connect origins", () => {
    const headers = buildSecurityHeaders({
      enableHsts: true,
      cspConnectSrcExtra: "https://example.com wss://example.com",
    });
    const hsts = headers.find(
      (header) => header.key === "Strict-Transport-Security",
    );
    expect(hsts?.value).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );

    const csp = buildContentSecurityPolicy(
      "https://example.com wss://example.com",
    );
    expect(csp).toContain("https://example.com");
    expect(csp).toContain("wss://example.com");
  });
});
