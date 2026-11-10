import { describe, expect, it, vi } from "vitest";
import { cached } from "./cache";

describe("cached", () => {
  it("keeps a value for a fixed ttl and reuses it", async () => {
    const load = vi.fn(async () => 1);
    await cached("cache-test-fixed", 60_000, load);
    await cached("cache-test-fixed", 60_000, load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("lets the ttl depend on the value (short for partial results)", async () => {
    vi.useFakeTimers();
    try {
      const load = vi.fn(async () => ({ partial: true }));
      const ttl = (v: { partial: boolean }) => (v.partial ? 1_000 : 60_000);
      await cached("cache-test-fn", ttl, load);
      await cached("cache-test-fn", ttl, load);
      expect(load).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1_500);
      await cached("cache-test-fn", ttl, load);
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
