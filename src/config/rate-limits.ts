/**
 * Rate-limit policy (docs/07 §5), with docs/03 §13 reconciliation notes.
 *
 * docs/07 (authoritative for G12 code-complete):
 * - financial writes: 30/minute/user, burst 10
 * - invitations: 5/hour/Admin (Edge also targets 20/day/group — follow-up)
 *
 * docs/03 suggested finer buckets (not yet split in this in-memory store):
 * - contributions 60/minute, loans/payouts/other money 20/minute,
 *   configuration 30/minute, reversal 10/hour, cutover validation 20/hour,
 *   activation 3/hour. Prefer these when moving to Redis/Upstash per-operation
 *   keys; until then financial_write covers contribution/loan/payout/other/
 *   reversal mutations at the docs/07 ceiling.
 */

export type RateLimitOperation =
  | "financial_write"
  | "invitation"
  | "reversal"
  | "cutover_validation"
  | "cutover_activation"
  | "configuration";

export interface RateLimitPolicy {
  /** Maximum events allowed inside `windowMs`. */
  maxRequests: number;
  /** Sliding window length in milliseconds. */
  windowMs: number;
  /**
   * Optional short-window burst ceiling (docs/07 financial writes burst 10).
   * When set, both sustained and burst windows must allow the request.
   */
  burstMax?: number;
  burstWindowMs?: number;
}

export const RATE_LIMIT_POLICIES: Record<
  RateLimitOperation,
  RateLimitPolicy
> = {
  financial_write: {
    maxRequests: 30,
    windowMs: 60_000,
    burstMax: 10,
    burstWindowMs: 10_000,
  },
  invitation: {
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  },
  // Finer docs/03 buckets kept available for selective wiring / Redis swap.
  reversal: {
    maxRequests: 10,
    windowMs: 60 * 60 * 1000,
  },
  cutover_validation: {
    maxRequests: 20,
    windowMs: 60 * 60 * 1000,
  },
  cutover_activation: {
    maxRequests: 3,
    windowMs: 60 * 60 * 1000,
  },
  configuration: {
    maxRequests: 30,
    windowMs: 60_000,
  },
};
