import { createHash } from "node:crypto";
import type { Item, ItemScope, Trend, TrendLink } from "../types";
import { pubKey, tokens, sameStory, titleCase } from "./cluster";

const HALF_LIFE_H = 12;
const SCOPE_ORDER: ItemScope[] = ["local", "state", "national"];

function recency(ts: number | undefined, now: number): number {
  if (!ts) return 0.5;
  const hours = Math.max(0, now - ts) / 3_600_000;
  return Math.pow(0.5, hours / HALF_LIFE_H);
}

function ago(ms: number): string {
  const h = Math.max(1, Math.round(ms / 3_600_000));
  return h < 24 ? `${h} hour${h === 1 ? "" : "s"}` : `${Math.round(h / 24)} day${h >= 36 ? "s" : ""}`;
}

/** The most "central" headline of a cluster: highest average overlap with the others. */
function representative(news: Item[]): Item {
  if (news.length <= 2) return news.slice().sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0))[0];
  const sets = news.map((n) => tokens(n.title));
  let best = 0;
  let bestScore = -1;
  sets.forEach((a, i) => {
    let s = 0;
    sets.forEach((b, j) => {
      if (i === j) return;
      let inter = 0;
      for (const t of a) if (b.has(t)) inter++;
      s += inter / (a.size + b.size - inter || 1);
    });
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return news[best];
}

export function buildTrend(cluster: Item[], now = Date.now()): Trend {
  const news = cluster.filter((i) => i.kind !== "search");
  const search = cluster.filter((i) => i.kind === "search");

  const title = news.length ? representative(news).title : titleCase(search[0].title);

  // Distinct publishers (first spelling wins), plus Google Trends when search interest backs it.
  const seen = new Map<string, string>();
  for (const i of news) {
    const k = pubKey(i.source);
    if (k && !seen.has(k)) seen.set(k, i.source);
  }
  for (const s of search) for (const l of s.extra ?? []) {
    const k = pubKey(l.source);
    if (k && !seen.has(k)) seen.set(k, l.source);
  }
  const sources = [...seen.values()];
  if (search.length) sources.push("Google Trends");

  // Links: one per publisher first, then fill up to 5.
  const links: TrendLink[] = [];
  const usedUrls = new Set<string>();
  const usedPubs = new Set<string>();
  const pool: TrendLink[] = [
    ...news.map((i) => ({ source: i.source, url: i.url, title: i.title })),
    ...search.flatMap((s) => s.extra ?? []),
  ];
  for (const pass of [0, 1]) {
    for (const l of pool) {
      if (links.length >= 5 || usedUrls.has(l.url)) continue;
      const k = pubKey(l.source);
      if (pass === 0 && usedPubs.has(k)) continue;
      usedUrls.add(l.url);
      usedPubs.add(k);
      links.push(l);
    }
  }

  const scope = SCOPE_ORDER.find((s) => cluster.some((i) => i.scope === s)) ?? "national";
  const times = cluster.map((i) => i.publishedAt).filter((t): t is number => !!t);
  const newest = times.length ? Math.max(...times) : undefined;
  const distances = cluster.map((i) => i.distanceKm).filter((d): d is number => d !== undefined);

  // Score: freshness-weighted volume, a bonus for independent confirmation, and a local boost.
  // Stories from towns far from the user count for less than the user's own town.
  const near = (i: Item) => (i.distanceKm === undefined ? 1 : 1 / (1 + i.distanceKm / 40));
  let score = 0;
  for (const i of cluster) score += i.weight * recency(i.publishedAt, now) * near(i);
  score += 1.5 * Math.log2(1 + seen.size) + (search.length ? 1 : 0);
  if (scope === "local") score *= 1.2;

  const count = seen.size;
  const age = newest ? ` in the last ${ago(now - Math.min(...times))}` : "";
  const outlets = [...seen.values()].slice(0, 3).join(", ");
  const why =
    count > 0
      ? `${count} ${count === 1 ? "outlet reports" : "outlets report"} this${age}${outlets ? `, including ${outlets}` : ""}.` +
        (search.length ? " It is also rising in Google searches." : "")
      : "Searches for this are rising on Google.";

  const idKey = [...tokens(title)].sort().join(" ");
  return {
    id: createHash("sha1").update(idKey).digest("hex").slice(0, 10),
    title,
    sources,
    links,
    scope,
    score,
    confidence: sources.length >= 2 ? "confirmed" : "emerging",
    why,
    publishedAt: newest,
    similar: cluster.length - 1,
    distanceKm: distances.length ? Math.min(...distances) : undefined,
  };
}

/** Rank clusters, tag the strongest, and return the top N. */
export function rankTrends(clusters: Item[][], limit = 10, now = Date.now()): Trend[] {
  const trends = clusters.map((c) => buildTrend(c, now)).sort((a, b) => b.score - a.score);

  // Two clusters can still be the same story if their chosen headlines match; merge the lower one away.
  const kept: Trend[] = [];
  const keptTokens: Set<string>[] = [];
  for (const t of trends) {
    const tk = tokens(t.title);
    if (keptTokens.some((k) => sameStory(k, tk))) continue;
    kept.push(t);
    keptTokens.push(tk);
  }

  const top = kept.slice(0, limit);
  let hot = 0;
  for (const t of top) {
    const fresh = t.publishedAt !== undefined && now - t.publishedAt < 6 * 3_600_000;
    if (t.sources.length >= 3 && hot < 2) {
      t.tag = "Hot";
      hot++;
    } else if (t.sources.length >= 2 && fresh) {
      t.tag = "Rising";
    }
  }
  return top;
}
