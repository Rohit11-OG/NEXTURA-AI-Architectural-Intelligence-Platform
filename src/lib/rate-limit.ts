/**
 * In-memory rate limiter for API routes.
 *
 * For production with multiple instances, swap to Redis
 * (e.g. @upstash/ratelimit) — this works for single-server deploys.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Clean up expired entries periodically (every 60s).
// unref() so this timer never keeps the process alive on its own.
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
}, 60_000);
cleanupTimer.unref?.();

interface RateLimitConfig {
  /** Max requests allowed in the window */
  limit: number;
  /** Window duration in seconds */
  windowSeconds: number;
}

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

export function rateLimit(
  key: string,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    // New window
    const resetAt = now + config.windowSeconds * 1000;
    store.set(key, { count: 1, resetAt });
    return {
      success: true,
      limit: config.limit,
      remaining: config.limit - 1,
      resetAt,
    };
  }

  // Existing window
  entry.count++;
  store.set(key, entry);

  if (entry.count > config.limit) {
    return {
      success: false,
      limit: config.limit,
      remaining: 0,
      resetAt: entry.resetAt,
    };
  }

  return {
    success: true,
    limit: config.limit,
    remaining: config.limit - entry.count,
    resetAt: entry.resetAt,
  };
}

/**
 * Build a rate-limit key from request.
 * Uses userId (authenticated) or IP (anonymous).
 */
export function getRateLimitKey(
  request: Request,
  userId?: string
): string {
  if (userId) return `user:${userId}`;

  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";
  return `ip:${ip}`;
}

// ── Pre-built limiters for common use cases ──────────
export const RATE_LIMITS = {
  /** Auth endpoints: 10 req / 60s per IP */
  auth: { limit: 10, windowSeconds: 60 },
  /** Generation: 20 req / 60s per user */
  generate: { limit: 20, windowSeconds: 60 },
  /** General API: 60 req / 60s per user */
  api: { limit: 60, windowSeconds: 60 },
  /** Stripe checkout: 5 req / 60s per user */
  checkout: { limit: 5, windowSeconds: 60 },
} as const;

/**
 * Returns rate-limit headers for the response.
 */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
