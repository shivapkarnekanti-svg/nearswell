// Small in-memory TTL cache with in-flight de-duplication, so many users asking for the
// same place cost one upstream request. Per-process: on serverless hosts each instance has
// its own cache, so swap this for Redis/Upstash when deploying to several instances.

interface Entry {
  value: unknown;
  expires: number;
}

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 500;

/** `ttlMs` may be a function of the loaded value, e.g. to keep a partial result for less time. */
export async function cached<T>(key: string, ttlMs: number | ((value: T) => number), load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const run = load()
    .then((value) => {
      if (store.size >= MAX_ENTRIES) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
      store.set(key, { value, expires: Date.now() + (typeof ttlMs === "function" ? ttlMs(value) : ttlMs) });
      return value;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, run);
  return run;
}

export const MINUTE = 60_000;
