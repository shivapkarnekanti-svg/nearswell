import { afterEach, describe, expect, it, vi } from "vitest";
import { googleNewsEnabled } from "./googleNews";
import { licensedNewsGeo, licensedNewsTop, licensedProvider, parseGNews, parseNewsData } from "./licensedNews";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("parsers", () => {
  it("reads GNews articles and drops rows without a title or http url", () => {
    const items = parseGNews(
      {
        articles: [
          { title: "Austin FC wins", url: "https://kxan.com/a", publishedAt: "2026-11-09T18:00:00Z", source: { name: "KXAN" } },
          { title: "", url: "https://x.com/b", source: { name: "X" } },
          { title: "Bad link", url: "javascript:alert(1)", source: { name: "X" } },
        ],
      },
      "local",
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Austin FC wins", source: "KXAN", kind: "news", scope: "local" });
    expect(items[0].publishedAt).toBe(Date.UTC(2026, 10, 9, 18));
  });

  it("reads NewsData.io results and treats pubDate as UTC", () => {
    const [item] = parseNewsData(
      { results: [{ title: "Storm watch", link: "https://kut.org/s", source_name: "KUT", pubDate: "2026-11-09 18:00:00" }] },
      "state",
    );
    expect(item).toMatchObject({ title: "Storm watch", source: "KUT", scope: "state" });
    expect(item.publishedAt).toBe(Date.UTC(2026, 10, 9, 18));
  });

  it("survives malformed responses", () => {
    expect(parseGNews(null, "local")).toEqual([]);
    expect(parseNewsData({ results: "nope" }, "local")).toEqual([]);
  });
});

describe("provider selection", () => {
  it("needs both a known provider and a key", () => {
    vi.stubEnv("NEWS_API_PROVIDER", "gnews");
    vi.stubEnv("NEWS_API_KEY", "");
    expect(licensedProvider()).toBeNull();
    vi.stubEnv("NEWS_API_KEY", "k");
    expect(licensedProvider()).toBe("gnews");
    vi.stubEnv("NEWS_API_PROVIDER", "unknown");
    expect(licensedProvider()).toBeNull();
  });

  it("turns Google News off when a licensed API is set, unless forced on", () => {
    vi.stubEnv("ENABLE_GOOGLE_NEWS", "");
    vi.stubEnv("NEWS_API_PROVIDER", "");
    expect(googleNewsEnabled()).toBe(true);
    vi.stubEnv("NEWS_API_PROVIDER", "newsdata");
    vi.stubEnv("NEWS_API_KEY", "k");
    expect(googleNewsEnabled()).toBe(false);
    vi.stubEnv("ENABLE_GOOGLE_NEWS", "true");
    expect(googleNewsEnabled()).toBe(true);
  });
});

describe("requests", () => {
  it("returns nothing and makes no request without a provider", async () => {
    vi.stubEnv("NEWS_API_PROVIDER", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await licensedNewsGeo("Nowhere", "US", "local")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("queries GNews by quoted place and country, and tags distance", async () => {
    vi.stubEnv("NEWS_API_PROVIDER", "gnews");
    vi.stubEnv("NEWS_API_KEY", "secret");
    const f = vi.fn(async () => new Response(JSON.stringify({ articles: [{ title: "T", url: "https://a.com/1", source: { name: "A" } }] })));
    vi.stubGlobal("fetch", f);
    const items = await licensedNewsGeo("Lockhart, TX", "US", "local", 40);
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("gnews.io/api/v4/search");
    expect(url).toContain(encodeURIComponent('"Lockhart, TX"'));
    expect(url).toContain("country=us");
    expect(items[0].distanceKm).toBe(40);
  });

  it("surfaces an API failure so the source is reported as failed", async () => {
    vi.stubEnv("NEWS_API_PROVIDER", "newsdata");
    vi.stubEnv("NEWS_API_KEY", "secret");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("rate limited", { status: 429 })));
    await expect(licensedNewsTop("DE")).rejects.toThrow();
  });
});
