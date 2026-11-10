import type { Scope, TrendsResponse } from "./types";

export type Appearance = "system" | "light" | "dark";

export interface SavedPlace {
  lat: number;
  lon: number;
}

export interface Saved {
  place: SavedPlace | null;
  scope: Scope;
  km: number;
  ap: Appearance;
  hidden: string[]; // trend ids the user reported
  sensitive: boolean; // hide graphic crime and violence
  news: boolean;
  search: boolean;
}

export const DEFAULT_SAVED: Saved = {
  place: null,
  scope: "nearby",
  km: 25,
  ap: "system",
  hidden: [],
  sensitive: false,
  news: true,
  search: true,
};

const KEY = "nearswell:v1";

export function loadSaved(): Saved {
  try {
    return { ...DEFAULT_SAVED, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>) };
  } catch {
    return DEFAULT_SAVED;
  }
}

export function persist(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode or storage full: the app still works for this session */
  }
}

export interface TrendsArgs {
  lat: number;
  lon: number;
  scope: Scope;
  km: number;
  sensitive: boolean;
  widen: boolean;
}

function qs(a: TrendsArgs): string {
  return new URLSearchParams({
    lat: String(a.lat),
    lon: String(a.lon),
    scope: a.scope,
    km: String(a.km),
    sensitive: a.sensitive ? "hide" : "show",
    widen: a.widen ? "1" : "0",
  }).toString();
}

export async function fetchTrends(a: TrendsArgs, signal?: AbortSignal): Promise<TrendsResponse> {
  const res = await fetch(`/api/trends?${qs(a)}`, { signal });
  if (!res.ok) throw new Error(`trends ${res.status}`);
  return (await res.json()) as TrendsResponse;
}

export function cardUrl(a: TrendsArgs, opts: { light: boolean; trendId?: string }): string {
  const p = new URLSearchParams(qs(a));
  p.set("theme", opts.light ? "light" : "violet");
  if (opts.trendId) p.set("t", opts.trendId);
  return `/api/card?${p.toString()}`;
}

export function ago(iso: string | number | undefined): string {
  if (!iso) return "";
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
}

export const SCOPE_LABEL: Record<Scope, string> = {
  nearby: "Nearby",
  city: "City",
  state: "State",
  country: "Country",
};
