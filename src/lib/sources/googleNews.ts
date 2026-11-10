import { cached, MINUTE } from "../cache";
import type { Item, ItemScope } from "../types";
import { licensedProvider } from "./licensedNews";
import { readRssFeed } from "./rss";

// IMPORTANT: Google states these feeds are "for personal, non-commercial use". That is fine
// for development, but a public product must swap this adapter for a licensed news API or
// direct publisher feeds. Set ENABLE_GOOGLE_NEWS=false to switch it off. When a licensed news
// API is configured (see licensedNews.ts) this feed turns off by itself unless it is set to "true".
export const googleNewsEnabled = () => {
  const v = process.env.ENABLE_GOOGLE_NEWS;
  return v === "true" || (v !== "false" && !licensedProvider());
};

function edition(cc: string): string {
  const c = cc.toUpperCase();
  return `hl=en-${c}&gl=${c}&ceid=${c}:en`;
}

const readFeed = (url: string, scope: ItemScope, distanceKm?: number): Promise<Item[]> =>
  readRssFeed(url, { scope, distanceKm });

/**
 * Headlines Google News files under a place ("Austin, TX"). Cities have a geo feed; states often
 * resolve to an empty topic (verified for Texas and California), so fall back to a search for the
 * last day of coverage that mentions the place.
 */
export function googleNewsGeo(place: string, cc: string, scope: ItemScope, distanceKm?: number, limit = 25): Promise<Item[]> {
  if (!googleNewsEnabled()) return Promise.resolve([]);
  const geoUrl = `https://news.google.com/rss/headlines/section/geo/${encodeURIComponent(place)}?${edition(cc)}`;
  const searchUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`${place} when:1d`)}&${edition(cc)}`;
  return cached(`gn-geo:${cc}:${place}`, 20 * MINUTE, async () => {
    let items = await readFeed(geoUrl, scope);
    if (items.length === 0) items = await readFeed(searchUrl, scope);
    return items.slice(0, limit);
  }).then((items) => (distanceKm === undefined ? items : items.map((i) => ({ ...i, distanceKm }))));
}

/** Top national headlines for a country. */
export function googleNewsTop(cc: string, limit = 25): Promise<Item[]> {
  if (!googleNewsEnabled()) return Promise.resolve([]);
  const url = `https://news.google.com/rss?${edition(cc)}`;
  return cached(`gn-top:${cc}`, 20 * MINUTE, async () => (await readFeed(url, "national")).slice(0, limit));
}
