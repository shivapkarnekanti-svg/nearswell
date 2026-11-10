import { asArray, fetchText, text, xml } from "../http";
import { cached, MINUTE } from "../cache";
import type { Item, ItemScope } from "../types";

/** "500+" -> 500, "2K+" -> 2000, "1M+" -> 1_000_000. */
export function parseTraffic(raw: string): number {
  const m = /^([\d.,]+)\s*([KkMm])?/.exec(raw.trim());
  if (!m) return 0;
  const n = Number(m[1].replace(/,/g, ""));
  const mult = m[2] ? (m[2].toLowerCase() === "m" ? 1_000_000 : 1000) : 1;
  return Number.isFinite(n) ? n * mult : 0;
}

/**
 * Google Trends "trending now" RSS. `geo` is a country code ("US") or, for the US, an ISO
 * 3166-2 region ("US-TX"); both verified in the live spike. Note: the feed is shallow
 * (about 20 items) and Google's terms for it are informal, so treat it as a best-effort source.
 */
export function googleTrends(geo: string, scope: ItemScope): Promise<Item[]> {
  return cached(`gt:${geo}`, 20 * MINUTE, async () => {
    const body = await fetchText(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`);
    if (!body) throw new Error("google-trends unavailable");
    const doc = xml.parse(body) as { rss?: { channel?: { item?: unknown } } };
    const items = asArray(doc.rss?.channel?.item as Record<string, unknown> | Record<string, unknown>[]);
    return items
      .map((it): Item | null => {
        const title = text(it.title);
        if (!title) return null;
        const news = asArray(it["ht:news_item"] as Record<string, unknown> | Record<string, unknown>[]);
        const links = news
          .map((n) => ({
            source: text(n["ht:news_item_source"]) || "News",
            url: text(n["ht:news_item_url"]),
            title: text(n["ht:news_item_title"]),
          }))
          .filter((l) => l.url && l.title);
        const published = Date.parse(text(it.pubDate));
        return {
          title,
          url: links[0]?.url ?? text(it.link),
          source: "Google Trends",
          kind: "search",
          scope,
          publishedAt: Number.isFinite(published) ? published : undefined,
          weight: Math.max(1, Math.log10(Math.max(parseTraffic(text(it["ht:approx_traffic"])), 10))),
          aliases: links.map((l) => l.title),
          extra: links,
        };
      })
      .filter((i): i is Item => i !== null);
  });
}
