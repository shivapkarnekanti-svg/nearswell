import { describe, expect, it } from "vitest";
import { getTrends } from "./trends";
import { QuerySchema } from "./types";

// Hits the real network. Run with: RUN_LIVE=1 npx vitest run src/lib/live.smoke.test.ts
const isHttp = (u: string) => /^https?:\/\//i.test(u);

describe.skipIf(!process.env.RUN_LIVE)("live pipeline smoke", () => {
  it("Austin TX, city scope", { timeout: 90_000 }, async () => {
    process.env.ENABLE_GOOGLE_NEWS = "false";
    const q = QuerySchema.parse({ lat: 30.2672, lon: -97.7431, scope: "city" });
    const res = await getTrends(q);

    expect(res).not.toBeNull();
    expect(res!.sourcesUsed).toContain("local-feeds");
    expect(res!.trends.length).toBeGreaterThanOrEqual(5);
    for (const t of res!.trends) {
      expect(t.title.trim()).not.toBe("");
      expect(t.links.length).toBeGreaterThan(0);
      for (const l of t.links) expect(isHttp(l.url)).toBe(true);
    }
  });

  it("Lockhart TX, nearby 5 km", { timeout: 90_000 }, async () => {
    process.env.ENABLE_GOOGLE_NEWS = "false";
    const q = QuerySchema.parse({ lat: 29.8849, lon: -97.67, scope: "nearby", km: 5 });
    const res = await getTrends(q);

    expect(res).not.toBeNull();
    expect(Array.isArray(res!.trends)).toBe(true);
    // Thin data may widen the radius once; if it did, the response must say so.
    if (res!.widenedFrom !== undefined) {
      expect(res!.widenedFrom).toBe(5);
      expect(res!.km).toBeGreaterThan(5);
    } else {
      expect(res!.km).toBe(5);
    }
    for (const t of res!.trends) {
      expect(t.title.trim()).not.toBe("");
      for (const l of t.links) expect(isHttp(l.url)).toBe(true);
    }
  });
});
