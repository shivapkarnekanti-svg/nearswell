import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cached, MINUTE } from "../cache";
import { haversineKm } from "../geo";
import type { Item, Place, Scope } from "../types";
import { readRssFeed } from "./rss";

export interface Feed {
  id: string;
  name: string;
  url: string;
  kind: "news" | "tv" | "radio" | "gov" | "police";
  level: "city" | "state";
  city?: string;
  admin1Code: string;
  countryCode: string;
  lat?: number;
  lon?: number;
  termsStatus: "unverified" | "checked";
  termsCheckedOn?: string;
}

// An outlet's coverage reaches past its city centre, so a feed counts for any place within this
// many km (or the user's radius when that is larger).
const METRO_KM = 30;
const PER_FEED = 15;
// A frozen or archive feed must not surface old stories as "trends". Items without a date are kept.
const MAX_AGE_MS = 7 * 24 * 3_600_000;
const WEIGHT: Record<Feed["kind"], number> = { news: 1, tv: 1, radio: 1, gov: 1.2, police: 1 };

/**
 * Only feeds whose terms were checked may run in production. Unverified feeds (personal-use or
 * unknown terms) stay available in development, or anywhere when ALLOW_UNVERIFIED_FEEDS=true.
 */
export function usableFeeds(feeds: Feed[], env: Record<string, string | undefined> = process.env): Feed[] {
  const allowUnverified = env.ALLOW_UNVERIFIED_FEEDS === "true" || (env.ALLOW_UNVERIFIED_FEEDS !== "false" && env.NODE_ENV !== "production");
  return allowUnverified ? feeds : feeds.filter((f) => f.termsStatus === "checked");
}

let registry: Feed[] | null = null;
function loadAllFeeds(): Feed[] {
  if (!registry) {
    try {
      const raw = JSON.parse(readFileSync(join(process.cwd(), "data", "feeds.json"), "utf8")) as { feeds?: Feed[] };
      registry = Array.isArray(raw.feeds) ? raw.feeds : [];
    } catch {
      registry = [];
    }
  }
  return registry;
}

export const loadFeeds = (): Feed[] => usableFeeds(loadAllFeeds());

/** Which registry feeds speak for this place at this scope, with the distance to the outlet's city. */
export function selectFeeds(feeds: Feed[], place: Pick<Place, "lat" | "lon" | "admin1Code" | "countryCode">, scope: Scope, km: number) {
  if (scope === "country") return [];
  const sameState = (f: Feed) => f.countryCode === place.countryCode && f.admin1Code === place.admin1Code;
  if (scope === "state") return feeds.filter((f) => f.level === "state" && sameState(f)).map((feed) => ({ feed, distanceKm: undefined }));

  const reach = scope === "city" ? METRO_KM : Math.max(km, METRO_KM);
  return feeds
    .filter((f) => f.level === "city" && f.lat !== undefined && f.lon !== undefined)
    .map((feed) => ({ feed, distanceKm: Math.round(haversineKm(place.lat, place.lon, feed.lat!, feed.lon!)) }))
    .filter((x) => x.distanceKm <= reach);
}

/** Recent headlines from curated local outlets. Empty when no outlet covers the place. */
export async function localFeeds(place: Place, scope: Scope, km: number, feeds: Feed[] = loadFeeds()): Promise<Item[]> {
  const picked = selectFeeds(feeds, place, scope, km);
  if (picked.length === 0) return [];

  const now = Date.now();
  const results = await Promise.allSettled(
    picked.map(({ feed, distanceKm }) =>
      cached(`feed:${feed.id}`, 15 * MINUTE, () =>
        readRssFeed(feed.url, {
          scope: feed.level === "state" ? "state" : "local",
          source: feed.name,
          weight: WEIGHT[feed.kind],
        }),
      ).then((items) =>
        items
          .filter((i) => i.publishedAt === undefined || now - i.publishedAt <= MAX_AGE_MS)
          .slice(0, PER_FEED)
          .map((i) => ({ ...i, distanceKm })),
      ),
    ),
  );

  const items = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  // One dead feed is normal. Report the source as failed only when every feed failed.
  if (items.length === 0 && results.every((r) => r.status === "rejected")) throw new Error("all local feeds unavailable");
  return items;
}
