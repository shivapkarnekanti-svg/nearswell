import { cached, MINUTE } from "../cache";
import { fetchText } from "../http";
import type { Item, ItemScope } from "../types";

// A licensed news API replaces Google News RSS (personal, non-commercial use only).
// Pick one with NEWS_API_PROVIDER=gnews|newsdata and NEWS_API_KEY=... and read that vendor's
// terms: the free tiers of most news APIs forbid production use. Neither parser below has been
// run against the live vendor API from this repo (no key was available), so check the first
// real response once you have a key.

export type Provider = "gnews" | "newsdata";

export function licensedProvider(): Provider | null {
  const p = process.env.NEWS_API_PROVIDER?.trim().toLowerCase();
  if (!process.env.NEWS_API_KEY?.trim()) return null;
  return p === "gnews" || p === "newsdata" ? p : null;
}

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function toItem(title: string, url: string, source: string, published: number, scope: ItemScope): Item | null {
  if (!title || !/^https?:\/\//i.test(url)) return null;
  return {
    title,
    url,
    source: source || "News",
    kind: "news",
    scope,
    publishedAt: Number.isFinite(published) ? published : undefined,
    weight: 1,
  };
}

/** GNews: { articles: [{ title, url, publishedAt (ISO), source: { name } }] } */
export function parseGNews(json: unknown, scope: ItemScope): Item[] {
  const rows = asRecord(json).articles;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const a = asRecord(r);
      return toItem(str(a.title), str(a.url), str(asRecord(a.source).name), Date.parse(str(a.publishedAt)), scope);
    })
    .filter((i): i is Item => i !== null);
}

/** NewsData.io: { results: [{ title, link, source_name, source_id, pubDate "YYYY-MM-DD HH:mm:ss" UTC }] } */
export function parseNewsData(json: unknown, scope: ItemScope): Item[] {
  const rows = asRecord(json).results;
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const a = asRecord(r);
      const raw = str(a.pubDate);
      const published = raw ? Date.parse(`${raw.replace(" ", "T")}Z`) : NaN;
      return toItem(str(a.title), str(a.link), str(a.source_name) || str(a.source_id), published, scope);
    })
    .filter((i): i is Item => i !== null);
}

async function getJson(url: string): Promise<unknown> {
  const body = await fetchText(url);
  if (!body) throw new Error("news api unavailable");
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("news api returned non-JSON");
  }
}

function requestUrl(provider: Provider, opts: { q?: string; cc: string; limit: number }): string {
  const key = encodeURIComponent(process.env.NEWS_API_KEY!.trim());
  const cc = opts.cc.toLowerCase();
  if (provider === "gnews") {
    const base = opts.q
      ? `https://gnews.io/api/v4/search?q=${encodeURIComponent(opts.q)}&in=title,description`
      : `https://gnews.io/api/v4/top-headlines?category=general`;
    return `${base}&lang=en&country=${cc}&max=${opts.limit}&apikey=${key}`;
  }
  const base = opts.q
    ? `https://newsdata.io/api/1/latest?q=${encodeURIComponent(opts.q)}`
    : `https://newsdata.io/api/1/latest?category=top`;
  return `${base}&language=en&country=${cc}&apikey=${key}`;
}

async function fetchNews(provider: Provider, q: string | undefined, cc: string, scope: ItemScope, limit: number): Promise<Item[]> {
  const json = await getJson(requestUrl(provider, { q, cc, limit }));
  const items = provider === "gnews" ? parseGNews(json, scope) : parseNewsData(json, scope);
  return items.slice(0, limit);
}

// Paid plans meter requests, so cache longer than the free feeds and share results per place.
const TTL = 30 * MINUTE;

/** Recent headlines that mention a place. Quoted so "Austin, TX" is matched as a phrase. */
export function licensedNewsGeo(place: string, cc: string, scope: ItemScope, distanceKm?: number, limit = 10): Promise<Item[]> {
  const provider = licensedProvider();
  if (!provider) return Promise.resolve([]);
  return cached(`ln-geo:${provider}:${cc}:${place}`, TTL, () => fetchNews(provider, `"${place}"`, cc, scope, limit)).then(
    (items) => (distanceKm === undefined ? items : items.map((i) => ({ ...i, distanceKm }))),
  );
}

/** Top national headlines for a country. */
export function licensedNewsTop(cc: string, limit = 10): Promise<Item[]> {
  const provider = licensedProvider();
  if (!provider) return Promise.resolve([]);
  return cached(`ln-top:${provider}:${cc}`, TTL, () => fetchNews(provider, undefined, cc, "national", limit));
}
