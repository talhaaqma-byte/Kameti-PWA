/**
 * Builds HTTP security headers for Next.js `headers()` and unit tests.
 * Keep CSP pragmatic for Next.js 16 (unsafe-inline for script/style); remove
 * unsafe-inline via nonces/hashes before locking down for production.
 */

export interface SecurityHeader {
  key: string;
  value: string;
}

export interface BuildSecurityHeadersOptions {
  /** When true, emit HSTS (only after HTTPS domain validation). */
  enableHsts?: boolean;
  /** Extra space-separated origins appended to connect-src. */
  cspConnectSrcExtra?: string;
}

const BASE_CONNECT_SRC = [
  "'self'",
  "https://*.supabase.co",
  "wss://*.supabase.co",
  "https://vercel.live",
] as const;

export function buildContentSecurityPolicy(
  cspConnectSrcExtra?: string,
): string {
  const connectSrc: string[] = [...BASE_CONNECT_SRC];
  const extra = cspConnectSrcExtra?.trim();
  if (extra) {
    for (const origin of extra.split(/\s+/)) {
      if (origin.length > 0) {
        connectSrc.push(origin);
      }
    }
  }

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // Next.js often requires style/script unsafe-inline until nonces/hashes land.
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'unsafe-inline'",
    `connect-src ${connectSrc.join(" ")}`,
  ].join("; ");
}

export function buildSecurityHeaders(
  options: BuildSecurityHeadersOptions = {},
): SecurityHeader[] {
  const enableHsts =
    options.enableHsts ?? process.env.ENABLE_HSTS === "true";
  const cspConnectSrcExtra =
    options.cspConnectSrcExtra ?? process.env.CSP_CONNECT_SRC_EXTRA;

  const headers: SecurityHeader[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    {
      key: "Referrer-Policy",
      value: "strict-origin-when-cross-origin",
    },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(cspConnectSrcExtra),
    },
  ];

  if (enableHsts) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    });
  }

  return headers;
}
