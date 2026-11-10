import { beforeEach, describe, expect, it } from "vitest";
import { _MAX_KEYS, _resetRateLimits, _trackedKeys, clientKey, limitRequest, rateLimit } from "./ratelimit";

const opts = { limit: 3, windowMs: 60_000 };

beforeEach(() => _resetRateLimits());

describe("rateLimit", () => {
  it("allows up to the limit then blocks with retryAfterSec", () => {
    const t = 1_000_000;
    expect(rateLimit("a", opts, t)).toMatchObject({ ok: true, remaining: 2 });
    expect(rateLimit("a", opts, t + 1000)).toMatchObject({ ok: true, remaining: 1 });
    expect(rateLimit("a", opts, t + 2000)).toMatchObject({ ok: true, remaining: 0 });
    const blocked = rateLimit("a", opts, t + 10_000);
    expect(blocked).toEqual({ ok: false, remaining: 0, retryAfterSec: 50 });
  });

  it("resets after the window", () => {
    const t = 5_000;
    for (let i = 0; i < 4; i++) rateLimit("a", opts, t);
    expect(rateLimit("a", opts, t + 59_999).ok).toBe(false);
    expect(rateLimit("a", opts, t + 60_000)).toMatchObject({ ok: true, remaining: 2 });
  });

  it("keeps keys independent", () => {
    for (let i = 0; i < 4; i++) rateLimit("a", opts, 0);
    expect(rateLimit("a", opts, 1).ok).toBe(false);
    expect(rateLimit("b", opts, 1).ok).toBe(true);
  });

  it("evicts expired entries and caps tracked keys", () => {
    for (let i = 0; i < _MAX_KEYS; i++) rateLimit(`k${i}`, opts, 0);
    expect(_trackedKeys()).toBe(_MAX_KEYS);
    // All expired: a new key triggers a sweep.
    rateLimit("fresh", opts, 120_000);
    expect(_trackedKeys()).toBe(1);
    // Live keys at the cap: oldest is dropped, size never exceeds the cap.
    for (let i = 0; i < _MAX_KEYS + 50; i++) rateLimit(`x${i}`, opts, 120_001);
    expect(_trackedKeys()).toBeLessThanOrEqual(_MAX_KEYS);
  });
});

describe("clientKey", () => {
  it("prefers the first x-forwarded-for entry", () => {
    const h = new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2", "x-real-ip": "3.3.3.3" });
    expect(clientKey(h)).toBe("1.1.1.1");
  });
  it("falls back to x-real-ip, then unknown", () => {
    expect(clientKey(new Headers({ "x-real-ip": "3.3.3.3" }))).toBe("3.3.3.3");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});

describe("limitRequest", () => {
  it("returns null until exceeded, then a 429 with Retry-After", async () => {
    const req = new Request("http://x/api", { headers: { "x-forwarded-for": "9.9.9.9" } });
    expect(limitRequest(req, "r", { limit: 1, windowMs: 60_000 })).toBeNull();
    const res = limitRequest(req, "r", { limit: 1, windowMs: 60_000 });
    expect(res?.status).toBe(429);
    expect(Number(res?.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await res?.json()).toEqual({ error: "rate_limited" });
    // Different route, same client: independent.
    expect(limitRequest(req, "other", { limit: 1, windowMs: 60_000 })).toBeNull();
  });

  it("gives callers without proxy headers a 10x shared allowance", () => {
    const req = new Request("http://x/api");
    for (let i = 0; i < 20; i++) expect(limitRequest(req, "shared", { limit: 2, windowMs: 60_000 })).toBeNull();
    expect(limitRequest(req, "shared", { limit: 2, windowMs: 60_000 })?.status).toBe(429);
  });
});
