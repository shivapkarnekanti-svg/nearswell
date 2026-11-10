import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetGdelt, gdeltArticles } from "./gdelt";

beforeEach(() => _resetGdelt());
afterEach(() => vi.unstubAllGlobals());

const article = { url: "https://x.com/a", title: "Austin news", seendate: "20261110T010000Z", domain: "x.com" };

describe("gdeltArticles cooldown", () => {
  it("stops calling GDELT for a while after a rate-limit reply", async () => {
    const f = vi.fn(async () => new Response("Please limit requests to one every 5 seconds", { status: 429 }));
    vi.stubGlobal("fetch", f);
    await expect(gdeltArticles("cooldown-q1", "local")).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(1);
    // A different query during the cooldown fails fast without a request.
    await expect(gdeltArticles("cooldown-q2", "local")).rejects.toThrow(/cooling down/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("treats a non-JSON 200 as a rate limit too", async () => {
    const f = vi.fn(async () => new Response("<html>slow down</html>", { status: 200 }));
    vi.stubGlobal("fetch", f);
    await expect(gdeltArticles("cooldown-q3", "local")).rejects.toThrow();
    await expect(gdeltArticles("cooldown-q4", "local")).rejects.toThrow(/cooling down/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("filters by headline and works normally when GDELT answers", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ articles: [article, { ...article, url: "https://x.com/b", title: "Florida jet crash" }] }))));
    const items = await gdeltArticles("cooldown-q5", "local", 25, "Austin");
    expect(items.map((i) => i.title)).toEqual(["Austin news"]);
  });
});
