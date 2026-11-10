// Offline place lookup backed by the GeoNames "cities5000" gazetteer (CC BY 4.0).
// No network calls, no usage-policy limits, and the user's exact position never leaves the server.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Place } from "./types";

// [name, asciiName, lat, lon, population, countryCode, admin1Code]
type Row = [string, string, number, number, number, string, string];
interface Db {
  admin1: Record<string, string>;
  rows: Row[];
  lower: string[]; // lowercased ascii names, same order as rows
}

let db: Db | null = null;
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function load(): Db {
  if (!db) {
    const raw = JSON.parse(readFileSync(join(process.cwd(), "data", "places.json"), "utf8")) as {
      admin1: Record<string, string>;
      places: Row[];
    };
    db = { admin1: raw.admin1, rows: raw.places, lower: raw.places.map((r) => r[1].toLowerCase()) };
  }
  return db;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

function toPlace(r: Row, distanceKm?: number): Place {
  const d = load();
  let country = r[5];
  try {
    country = regionNames.of(r[5]) ?? r[5];
  } catch {
    /* keep the code */
  }
  return {
    name: r[0],
    admin1: d.admin1[`${r[5]}.${r[6]}`] ?? "",
    admin1Code: r[6],
    countryCode: r[5],
    country,
    lat: r[2],
    lon: r[3],
    pop: r[4],
    ...(distanceKm === undefined ? {} : { distanceKm }),
  };
}

export { snap } from "./snap";

/** The closest sizeable town to a position. */
export function nearestPlace(lat: number, lon: number): Place | null {
  const { rows } = load();
  let best: Row | null = null;
  let bestD = Infinity;
  for (const minPop of [15000, 5000]) {
    for (const r of rows) {
      if (r[4] < minPop) continue;
      // cheap prefilter before the trig
      if (Math.abs(r[2] - lat) > 1.5 || Math.abs(r[3] - lon) > 2.5) continue;
      const d = haversineKm(lat, lon, r[2], r[3]);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    if (best && bestD <= 100) break;
  }
  return best ? toPlace(best, bestD) : null;
}

/** Towns within a radius, biggest first. */
export function placesWithin(lat: number, lon: number, km: number, minPop = 5000, limit = 6): Place[] {
  const { rows } = load();
  const dLat = km / 111 + 0.1;
  const out: { r: Row; d: number }[] = [];
  for (const r of rows) {
    if (r[4] < minPop || Math.abs(r[2] - lat) > dLat) continue;
    const d = haversineKm(lat, lon, r[2], r[3]);
    if (d <= km) out.push({ r, d });
  }
  out.sort((a, b) => b.r[4] - a.r[4]);
  return out.slice(0, limit).map((o) => toPlace(o.r, o.d));
}

/** Prefix search for the place picker. Accepts "austin", "austin tx", "austin, texas". */
export function searchPlaces(query: string, limit = 8): Place[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const { rows, lower, admin1 } = load();
  const [namePart, ...rest] = q.split(/[,]+/).map((s) => s.trim());
  const regionPart = rest.join(" ").trim();
  const hits: { i: number; starts: boolean }[] = [];
  for (let i = 0; i < rows.length; i++) {
    const n = lower[i];
    const starts = n.startsWith(namePart);
    if (!starts && !n.includes(namePart)) continue;
    if (regionPart) {
      const r = rows[i];
      const a1 = (admin1[`${r[5]}.${r[6]}`] ?? "").toLowerCase();
      const ok = r[6].toLowerCase() === regionPart || a1.startsWith(regionPart) || r[5].toLowerCase() === regionPart;
      if (!ok) continue;
    }
    hits.push({ i, starts });
  }
  hits.sort((a, b) => Number(b.starts) - Number(a.starts) || rows[b.i][4] - rows[a.i][4]);
  return hits.slice(0, limit).map((h) => toPlace(rows[h.i]));
}

/** "austin-tx" for US places, "paris-fr-11" elsewhere. */
function slugParts(name: string, cc: string, a1: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  return cc === "US" ? `${base}-${a1.toLowerCase()}` : `${base}-${cc.toLowerCase()}-${a1.toLowerCase()}`;
}

export function slugOf(p: Place): string {
  return slugParts(p.name, p.countryCode, p.admin1Code);
}

export function placeFromSlug(slug: string): Place | null {
  const { rows } = load();
  let best: Row | null = null;
  for (const r of rows) {
    if (best && r[4] <= best[4]) continue;
    if (slugParts(r[0], r[5], r[6]) === slug) best = r;
  }
  return best ? toPlace(best) : null;
}
