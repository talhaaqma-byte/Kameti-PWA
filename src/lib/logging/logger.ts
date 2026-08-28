import { createHash } from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

export interface LogFields {
  requestId?: string;
  operation?: string;
  code?: string;
  durationMs?: number;
  actorId?: string;
  groupId?: string;
  message?: string;
}

interface StructuredLogLine {
  ts: string;
  level: LogLevel;
  env: string;
  release: string | null;
  requestId?: string;
  operation?: string;
  code?: string;
  durationMs?: number;
  actorHash?: string;
  groupHash?: string;
  message: string;
}

function resolveEnv(): string {
  return (
    process.env.VERCEL_ENV ??
    process.env.NODE_ENV ??
    "development"
  );
}

function resolveRelease(): string | null {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.GITHUB_SHA?.trim() ||
    "";
  return sha.length > 0 ? sha : null;
}

/** Pseudonymous stable short hash of an id (never log raw UUIDs). */
export function hashIdentifier(value: string | undefined): string | undefined {
  if (!value || value.trim().length === 0) {
    return undefined;
  }
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const JWT_RE =
  /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g;
const LONG_HEX_RE = /\b[a-fA-F0-9]{32,}\b/g;
const LONG_B64_RE = /\b[A-Za-z0-9+/]{40,}={0,2}\b/g;
const COOKIE_RE =
  /(?:cookie|set-cookie|authorization|bearer)\s*[:=]\s*[^\s;,]+/gi;

/**
 * Strip emails, phones, JWTs, long hex/base64, and cookie/auth material.
 * Never pass full stacks to clients; server logs may keep name + redacted message.
 */
export function redactSensitiveText(value: string): string {
  return value
    .replace(JWT_RE, "[REDACTED_JWT]")
    .replace(EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(PHONE_RE, "[REDACTED_PHONE]")
    .replace(LONG_HEX_RE, "[REDACTED_HEX]")
    .replace(LONG_B64_RE, "[REDACTED_B64]")
    .replace(COOKIE_RE, "[REDACTED_SECRET]");
}

export function redactError(error: unknown): {
  name: string;
  message: string;
} {
  if (error instanceof Error) {
    return {
      name: error.name || "Error",
      message: redactSensitiveText(error.message || "unknown"),
    };
  }
  if (typeof error === "string") {
    return { name: "Error", message: redactSensitiveText(error) };
  }
  return { name: "Error", message: "unknown" };
}

function emit(level: LogLevel, fields: LogFields): void {
  const line: StructuredLogLine = {
    ts: new Date().toISOString(),
    level,
    env: resolveEnv(),
    release: resolveRelease(),
    requestId: fields.requestId,
    operation: fields.operation,
    code: fields.code,
    durationMs: fields.durationMs,
    actorHash: hashIdentifier(fields.actorId),
    groupHash: hashIdentifier(fields.groupId),
    message: redactSensitiveText(fields.message ?? level),
  };

  const payload = JSON.stringify(line);
  if (level === "error") {
    console.error(payload);
  } else if (level === "warn") {
    console.warn(payload);
  } else {
    console.info(payload);
  }
}

export function logInfo(fields: LogFields): void {
  emit("info", fields);
}

export function logWarn(fields: LogFields): void {
  emit("warn", fields);
}

export function logError(fields: LogFields): void {
  emit("error", fields);
}
