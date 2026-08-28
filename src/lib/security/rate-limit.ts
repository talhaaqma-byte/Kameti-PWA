/**
 * In-memory sliding-window rate limiter keyed by operation|actorId|groupId
 * with an IP fallback key when actor/group are missing.
 *
 * Multi-instance production MUST replace `MemoryRateLimitStore` with a shared
 * store (Redis/Upstash). Keep `RateLimitStore` as the swap point; policies
 * stay in `src/config/rate-limits.ts`.
 */

import {
  RATE_LIMIT_POLICIES,
  type RateLimitOperation,
  type RateLimitPolicy,
} from "@/config/rate-limits";
import { createActionFailure } from "@/lib/errors/action-result";
import type { ActionFailure } from "@/types/actions";
import type { UUID } from "@/types/domain";

export interface RateLimitStore {
  /** Read-only timestamps still inside `windowMs` (does not mutate retention). */
  peek(key: string, nowMs: number, windowMs: number): number[];
  /**
   * Record a hit, prune entries older than `retainWindowMs`, return timestamps
   * still inside `retainWindowMs`.
   */
  hit(key: string, nowMs: number, retainWindowMs: number): number[];
  clear(): void;
}

class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, number[]>();

  peek(key: string, nowMs: number, windowMs: number): number[] {
    const cutoff = nowMs - windowMs;
    const existing = this.buckets.get(key) ?? [];
    return existing.filter((ts) => ts > cutoff);
  }

  hit(key: string, nowMs: number, retainWindowMs: number): number[] {
    const cutoff = nowMs - retainWindowMs;
    const existing = this.buckets.get(key) ?? [];
    const kept = existing.filter((ts) => ts > cutoff);
    kept.push(nowMs);
    if (kept.length === 0) {
      this.buckets.delete(key);
      return [];
    }
    this.buckets.set(key, kept);
    return [...kept];
  }

  clear(): void {
    this.buckets.clear();
  }
}

/** Shared process store — swap via `setRateLimitStore` for Redis/tests. */
let store: RateLimitStore = new MemoryRateLimitStore();

export function setRateLimitStore(next: RateLimitStore): void {
  store = next;
}

export function resetRateLimitStore(): void {
  store = new MemoryRateLimitStore();
}

export function getRateLimitStore(): RateLimitStore {
  return store;
}

export interface CheckRateLimitInput {
  operation: RateLimitOperation;
  actorId: string;
  groupId?: string;
  ip?: string;
  /** Injected clock for tests. */
  nowMs?: number;
  /** Override policy (tests only). */
  policy?: RateLimitPolicy;
}

export interface CheckRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function buildRateLimitKey(input: {
  operation: RateLimitOperation;
  actorId: string;
  groupId?: string;
  ip?: string;
}): string {
  const actor = input.actorId.trim() || "anonymous";
  const group = input.groupId?.trim();
  if (group) {
    return `${input.operation}|${actor}|${group}`;
  }
  const ip = input.ip?.trim();
  if (ip) {
    return `${input.operation}|ip:${ip}`;
  }
  return `${input.operation}|${actor}|nogroup`;
}

function retryAfterFromWindow(
  timestamps: readonly number[],
  nowMs: number,
  windowMs: number,
  maxRequests: number,
): number {
  if (timestamps.length < maxRequests) {
    return 0;
  }
  const oldest = timestamps[0];
  if (oldest === undefined) {
    return 1;
  }
  const retryMs = oldest + windowMs - nowMs;
  return Math.max(1, Math.ceil(retryMs / 1000));
}

export function checkRateLimit(
  input: CheckRateLimitInput,
): CheckRateLimitResult {
  const policy = input.policy ?? RATE_LIMIT_POLICIES[input.operation];
  const nowMs = input.nowMs ?? Date.now();
  const key = buildRateLimitKey(input);

  const sustainedPeek = store.peek(key, nowMs, policy.windowMs);
  if (sustainedPeek.length >= policy.maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: retryAfterFromWindow(
        sustainedPeek,
        nowMs,
        policy.windowMs,
        policy.maxRequests,
      ),
    };
  }

  const burstMax = policy.burstMax;
  const burstWindowMs = policy.burstWindowMs;
  if (
    typeof burstMax === "number" &&
    typeof burstWindowMs === "number" &&
    burstMax > 0 &&
    burstWindowMs > 0
  ) {
    const burstPeek = store.peek(key, nowMs, burstWindowMs);
    if (burstPeek.length >= burstMax) {
      return {
        allowed: false,
        retryAfterSeconds: retryAfterFromWindow(
          burstPeek,
          nowMs,
          burstWindowMs,
          burstMax,
        ),
      };
    }
  }

  const retainWindowMs = Math.max(policy.windowMs, burstWindowMs ?? 0);
  store.hit(key, nowMs, retainWindowMs);
  return { allowed: true, retryAfterSeconds: 0 };
}

export interface EnforceRateLimitInput extends CheckRateLimitInput {
  requestId: UUID;
}

/**
 * Returns an ActionFailure when limited; otherwise null so the caller proceeds.
 */
export function enforceRateLimit(
  input: EnforceRateLimitInput,
): ActionFailure | null {
  const result = checkRateLimit(input);
  if (result.allowed) {
    return null;
  }
  return createActionFailure(
    input.requestId,
    "RATE_LIMITED",
    "errors.rate_limited",
    true,
  );
}
