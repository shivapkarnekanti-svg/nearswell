import { z } from "zod";

export const SCOPES = ["nearby", "city", "state", "country"] as const;
export type Scope = (typeof SCOPES)[number];

/** Validated query for /api/trends. */
export const QuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  scope: z.enum(SCOPES).default("nearby"),
  km: z.coerce.number().int().min(1).max(100).default(25),
  sensitive: z.enum(["show", "hide"]).default("show"),
  widen: z.enum(["0", "1"]).default("1"), // "0" = keep the exact radius even when data is thin
});
export type TrendsQuery = z.infer<typeof QuerySchema>;

export interface Place {
  name: string;
  admin1: string; // state / province name, may be empty
  admin1Code: string; // e.g. "TX" for US
  countryCode: string; // ISO 3166-1 alpha-2
  country: string;
  lat: number;
  lon: number;
  pop: number;
  distanceKm?: number;
}

export type ItemKind = "news" | "search" | "event";
export type ItemScope = "local" | "state" | "national";

/** One raw record from one source, before clustering. */
export interface Item {
  title: string;
  url: string;
  source: string; // publisher name or domain, or "Google Trends"
  kind: ItemKind;
  scope: ItemScope;
  publishedAt?: number; // epoch ms
  weight: number; // source-specific importance, roughly 0.5 to 3
  aliases?: string[]; // other headlines tied to this item (Google Trends news items)
  extra?: { source: string; url: string; title: string }[];
  distanceKm?: number; // distance from the user for items tied to a nearby town
}

export interface TrendLink {
  source: string;
  url: string;
  title: string;
}

/** A cluster of items about the same thing: what the user sees. */
export interface Trend {
  id: string;
  title: string;
  sources: string[]; // distinct publishers, plus "Google Trends" for search interest
  links: TrendLink[];
  scope: ItemScope;
  score: number;
  tag?: "Hot" | "Rising";
  confidence: "confirmed" | "emerging";
  why: string;
  publishedAt?: number;
  similar: number; // how many other items were grouped into this trend
  distanceKm?: number;
}

export interface TrendsResponse {
  place: Pick<Place, "name" | "admin1" | "admin1Code" | "country" | "countryCode"> & { slug: string };
  scope: Scope;
  km: number; // radius actually used (nearby scope)
  widenedFrom?: number; // set when the radius was widened because data was thin
  areaLabel: string;
  trends: Trend[];
  updatedAt: string;
  sourcesUsed: string[];
  failedSources: string[];
  partial: boolean; // true when at least one source failed
}
