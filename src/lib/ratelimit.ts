// Small in-memory fixed-window rate limiter. Per-process: with several instances each one
// counts on its own, so swap the store for Redis/Upstash when deploying to more than one.

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

interface Entry {
  count: number;
  resetAt: number;
}

const MAX_KEYS = 10_000;
const store = new Map<string, Entry>();

function sweep(now: number): void {
  for (const [key, entry] of store) if (entry.resetAt <= now) store.delete(key);
}

export function rateLimit(key: string, { limit, windowMs }: RateLimitOptions, now: number = Date.now()): RateLimitResult {
  let entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    if (!entry && store.size >= MAX_KEYS) {
      sweep(now);
      // Still full of live keys: drop the oldest-inserted one so memory stays bounded.
      if (store.size >= MAX_KEYS) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
    }
    store.delete(key); // re-insert so insertion order tracks window start
    entry = { count: 0, resetAt: now + windowMs };
    store.set(key, entry);
  }
  entry.count += 1;
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  if (entry.count > limit) return { ok: false, remaining: 0, retryAfterSec };
  return { ok: true, remaining: limit - entry.count, retryAfterSec };
}

/**
 * Client identity from proxy headers. x-forwarded-for is client-controlled unless a trusted
 * proxy overwrites it, so this is only meaningful behind one that sets it.
 */
export function clientKey(headers: Headers): string {
  const first = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (first) return first;
  return headers.get("x-real-ip")?.trim() || "unknown";
}

/** Returns a 429 response when the caller is over the limit for this route, else null. */
export function limitRequest(request: Request, route: string, options: RateLimitOptions): Response | null {
  const client = clientKey(request.headers);
  // Without proxy headers every caller shares the "unknown" bucket, so give it a 10x allowance:
  // a global backstop, not a per-person limit.
  const effective = client === "unknown" ? { ...options, limit: options.limit * 10 } : options;
  const result = rateLimit(`${route}:${client}`, effective);
  if (result.ok) return null;
  return Response.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": String(result.retryAfterSec) } });
}

/** Test helpers. */
export function _resetRateLimits(): void {
  store.clear();
}
export function _trackedKeys(): number {
  return store.size;
}
export const _MAX_KEYS = MAX_KEYS;
