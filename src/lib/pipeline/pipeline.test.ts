import { describe, expect, it } from "vitest";
import { parseTraffic } from "../sources/googleTrends";
import type { Item } from "../types";
import { canonicalUrl, clusterItems, pubKey } from "./cluster";
import { filterItems, isFamilySafe } from "./filter";
import { rankTrends } from "./rank";

const now = Date.UTC(2026, 10, 9, 20, 0, 0);
const hoursAgo = (h: number) => now - h * 3_600_000;

function news(title: string, source: string, url: string, h = 1, extra: Partial<Item> = {}): Item {
  return { title, source, url, kind: "news", scope: "local", publishedAt: hoursAgo(h), weight: 1, ...extra };
}

describe("dedupe", () => {
  it("merges the same story from different outlets and tracking URLs into one cluster", () => {
    const items = [
      news("Austin FC hosts Seattle in playoff semifinal tonight", "KXAN", "https://kxan.com/a?utm_source=x"),
      news("Austin FC hosts Seattle in playoff semifinal tonight", "KVUE", "https://kvue.com/b"),
      news("Playoff semifinal tonight: Austin FC hosts Seattle", "KUT", "https://kut.org/c"),
      news("City council approves downtown parking changes", "Austin Monitor", "https://monitor.com/d"),
    ];
    const clusters = clusterItems(items);
    expect(clusters).toHaveLength(2);
    expect(clusters.map((c) => c.length).sort()).toEqual([1, 3]);
  });

  it("treats the same URL with and without tracking params as one item", () => {
    expect(canonicalUrl("https://www.site.com/story/?utm_source=a&id=3")).toBe(
      canonicalUrl("https://site.com/story?id=3&utm_medium=b"),
    );
  });

  it("recognises one publisher across name and domain spellings", () => {
    expect(pubKey("KXAN")).toBe(pubKey("kxan.com"));
    expect(pubKey("The Texas Tribune")).toBe(pubKey("texastribune.org"));
  });

  it("attaches a search trend to the news that mentions it", () => {
    const search: Item = {
      title: "damar hamlin",
      url: "https://trends.example/x",
      source: "Google Trends",
      kind: "search",
      scope: "national",
      weight: 2.7,
      publishedAt: hoursAgo(1),
    };
    const clusters = clusterItems([
      search,
      news("Damar Hamlin: My heart stopped in an NFL game, the hardest part came next", "USA Today", "https://usat.com/1", 2, {
        scope: "national",
      }),
      news("Local bakery opens second location", "KUT", "https://kut.org/z"),
    ]);
    expect(clusters).toHaveLength(2);
    const merged = clusters.find((c) => c.length === 2)!;
    const [trend] = rankTrends([merged], 10, now);
    expect(trend.sources).toContain("Google Trends");
    expect(trend.sources).toContain("USA Today");
    expect(trend.confidence).toBe("confirmed");
  });
});

describe("ranking", () => {
  it("marks one-source trends as emerging and ranks fresher, better-confirmed stories first", () => {
    const strong = [
      news("Storm watch issued for Central Texas", "KXAN", "https://a/1", 1),
      news("Storm watch issued for Central Texas region", "KVUE", "https://a/2", 2),
      news("Central Texas storm watch issued", "KUT", "https://a/3", 2),
    ];
    const weak = [news("Barton Springs reopens after repairs", "KUT", "https://b/1", 20)];
    const trends = rankTrends([weak, strong], 10, now);
    expect(trends[0].title).toMatch(/storm watch/i);
    expect(trends[0].tag).toBe("Hot");
    expect(trends[1].confidence).toBe("emerging");
    expect(trends[1].tag).toBeUndefined();
  });
});

describe("family-safe filter", () => {
  it("drops adult and profane items, and blocked publishers", () => {
    const items = [
      news("Free porn videos tonight", "Site", "https://example.com/1"),
      news("Nude beach opens downtown", "KXAN", "https://kxan.com/2"),
      news("Harmless local bake sale", "pornhub.com", "https://pornhub.com/3"),
      news("Library extends weekend hours", "KUT", "https://kut.org/4"),
    ];
    const kept = filterItems(items, { hideSensitive: false });
    expect(kept.map((i) => i.title)).toEqual(["Library extends weekend hours"]);
  });

  it("only hides violent news when the user opts in", () => {
    const items = [
      news("Man killed in downtown shooting", "KXAN", "https://kxan.com/1"),
      news("Library extends weekend hours", "KUT", "https://kut.org/2"),
    ];
    expect(filterItems(items, { hideSensitive: false })).toHaveLength(2);
    expect(filterItems(items, { hideSensitive: true })).toHaveLength(1);
  });

  it("always blocks self-harm topics, even when sensitive news is shown", () => {
    const items = [
      news("Deaths by suicide in fire department prompt review", "TPR", "https://tpr.org/1"),
      news("Library extends weekend hours", "KUT", "https://kut.org/2"),
    ];
    expect(filterItems(items, { hideSensitive: false }).map((i) => i.title)).toEqual(["Library extends weekend hours"]);
  });

  it("keeps ordinary place names that contain risky letter runs", () => {
    expect(isFamilySafe("Scunthorpe United beat Sussex 2-0")).toBe(true);
    expect(isFamilySafe("Essex County fair opens Saturday")).toBe(true);
  });

  it("also checks the headlines attached to a search trend", () => {
    const search: Item = {
      title: "pop star",
      url: "https://t/x",
      source: "Google Trends",
      kind: "search",
      scope: "national",
      weight: 2,
      aliases: ["Pop star leaks nude photos"],
    };
    expect(filterItems([search], { hideSensitive: false })).toHaveLength(0);
  });
});

describe("google trends traffic", () => {
  it("parses approximate traffic strings", () => {
    expect(parseTraffic("500+")).toBe(500);
    expect(parseTraffic("2K+")).toBe(2000);
    expect(parseTraffic("1M+")).toBe(1_000_000);
    expect(parseTraffic("")).toBe(0);
  });
});
