import { describe, it, expect, beforeEach } from "vitest";
import { rateLimit, getRateLimitKey, RATE_LIMITS, rateLimitHeaders } from "@/lib/rate-limit";

describe("rateLimit", () => {
  beforeEach(() => {
    // Each test starts with fresh keys due to unique identifiers
  });

  it("allows requests within the limit", () => {
    const key = `test-allow-${Date.now()}`;
    const result = rateLimit(key, { limit: 5, windowSeconds: 60 });

    expect(result.success).toBe(true);
    expect(result.remaining).toBe(4);
    expect(result.limit).toBe(5);
  });

  it("blocks requests exceeding the limit", () => {
    const key = `test-block-${Date.now()}`;
    const config = { limit: 3, windowSeconds: 60 };

    rateLimit(key, config); // 1
    rateLimit(key, config); // 2
    rateLimit(key, config); // 3
    const result = rateLimit(key, config); // 4 → blocked

    expect(result.success).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("tracks remaining count correctly", () => {
    const key = `test-remaining-${Date.now()}`;
    const config = { limit: 5, windowSeconds: 60 };

    const r1 = rateLimit(key, config);
    const r2 = rateLimit(key, config);
    const r3 = rateLimit(key, config);

    expect(r1.remaining).toBe(4);
    expect(r2.remaining).toBe(3);
    expect(r3.remaining).toBe(2);
  });

  it("sets resetAt in the future", () => {
    const key = `test-reset-${Date.now()}`;
    const result = rateLimit(key, { limit: 10, windowSeconds: 30 });

    expect(result.resetAt).toBeGreaterThan(Date.now());
    expect(result.resetAt).toBeLessThanOrEqual(Date.now() + 30_000 + 100);
  });
});

describe("getRateLimitKey", () => {
  it("returns user key when userId provided", () => {
    const req = new Request("http://localhost/api/test");
    const key = getRateLimitKey(req, "user123");
    expect(key).toBe("user:user123");
  });

  it("extracts IP from x-forwarded-for header", () => {
    const req = new Request("http://localhost/api/test", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    const key = getRateLimitKey(req);
    expect(key).toBe("ip:1.2.3.4");
  });

  it("returns unknown when no IP available", () => {
    const req = new Request("http://localhost/api/test");
    const key = getRateLimitKey(req);
    expect(key).toBe("ip:unknown");
  });
});

describe("RATE_LIMITS", () => {
  it("has expected presets", () => {
    expect(RATE_LIMITS.auth).toEqual({ limit: 10, windowSeconds: 60 });
    expect(RATE_LIMITS.generate).toEqual({ limit: 20, windowSeconds: 60 });
    expect(RATE_LIMITS.api).toEqual({ limit: 60, windowSeconds: 60 });
    expect(RATE_LIMITS.checkout).toEqual({ limit: 5, windowSeconds: 60 });
  });
});

describe("rateLimitHeaders", () => {
  it("returns correct header strings", () => {
    const headers = rateLimitHeaders({
      success: true,
      limit: 10,
      remaining: 7,
      resetAt: 1700000000000,
    });

    expect(headers["X-RateLimit-Limit"]).toBe("10");
    expect(headers["X-RateLimit-Remaining"]).toBe("7");
    expect(headers["X-RateLimit-Reset"]).toBe("1700000000");
  });
});
