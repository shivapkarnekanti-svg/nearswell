import { cached, MINUTE } from "../cache";
import { fetchText } from "../http";
import { haversineKm } from "../geo";
import type { Item } from "../types";

// Ticketmaster Discovery API (free key, default quota 5,000 calls a day and 5 per second).
// Terms of use (checked 2026-11-09): do not cache Event Content beyond a reasonable period, remove
// content within 24 hours when asked, and do not derive revenue from the API. Read them again
// before adding ads or paid tiers to Nearswell. https://developer.ticketmaster.com/support/terms-of-use/

export const ticketmasterEnabled = () => Boolean(process.env.TICKETMASTER_API_KEY?.trim());

const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";

/** Standard geohash. The API's `latlong` filter is deprecated in favour of `geoPoint` (a geohash). */
export function geohash(lat: number, lon: number, precision = 7): string {
  const latR: [number, number] = [-90, 90];
  const lonR: [number, number] = [-180, 180];
  let hash = "";
  let bits = 0;
  let ch = 0;
  let evenBit = true;
  while (hash.length < precision) {
    const r = evenBit ? lonR : latR;
    const v = evenBit ? lon : lat;
    const mid = (r[0] + r[1]) / 2;
    if (v >= mid) {
      ch = (ch << 1) | 1;
      r[0] = mid;
    } else {
      ch <<= 1;
      r[1] = mid;
    }
    evenBit = !evenBit;
    if (++bits === 5) {
      hash += BASE32[ch];
      bits = 0;
      ch = 0;
    }
  }
  return hash;
}

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** { _embedded: { events: [{ name, url, _embedded: { venues: [{ name, location: { latitude, longitude } }] } }] } } to items. */
export function parseTicketmaster(json: unknown, lat: number, lon: number): Item[] {
  const events = asRecord(asRecord(json)._embedded).events;
  if (!Array.isArray(events)) return [];
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const e of events) {
    const ev = asRecord(e);
    const name = str(ev.name);
    const url = str(ev.url);
    if (!name || !/^https?:\/\//i.test(url) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const venue = asRecord((Array.isArray(asRecord(ev._embedded).venues) ? (asRecord(ev._embedded).venues as unknown[]) : [])[0]);
    const loc = asRecord(venue.location);
    const vLat = Number(loc.latitude);
    const vLon = Number(loc.longitude);
    const venueName = str(venue.name);
    items.push({
      // Name the venue when known: "Taylor Swift at Moody Center".
      title: venueName && !name.toLowerCase().includes(venueName.toLowerCase()) ? `${name} at ${venueName}` : name,
      url,
      source: "Ticketmaster",
      kind: "event",
      scope: "local",
      // No publish time: an upcoming event is current, and ranking treats a missing time as neutral.
      weight: 1,
      distanceKm: Number.isFinite(vLat) && Number.isFinite(vLon) ? Math.round(haversineKm(lat, lon, vLat, vLon)) : undefined,
    });
  }
  return items;
}

const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

/** The most relevant events in the next 7 days around a point. Off (returns []) without TICKETMASTER_API_KEY. */
export function ticketmasterEvents(lat: number, lon: number, km: number, limit = 15): Promise<Item[]> {
  const key = process.env.TICKETMASTER_API_KEY?.trim();
  if (!key) return Promise.resolve([]);
  const radius = Math.max(1, Math.min(100, Math.round(km)));
  const la = Math.round(lat * 100) / 100;
  const lo = Math.round(lon * 100) / 100;
  return cached(`tm:${la},${lo},${radius}`, 30 * MINUTE, async () => {
    const now = Date.now();
    const params = new URLSearchParams({
      apikey: key,
      geoPoint: geohash(la, lo),
      radius: String(radius),
      unit: "km",
      size: String(limit),
      sort: "relevance,desc",
      startDateTime: iso(now),
      endDateTime: iso(now + 7 * 24 * 3_600_000),
    });
    const body = await fetchText(`https://app.ticketmaster.com/discovery/v2/events.json?${params}`);
    if (!body) throw new Error("ticketmaster unavailable");
    try {
      return parseTicketmaster(JSON.parse(body), la, lo);
    } catch {
      throw new Error("ticketmaster returned non-JSON");
    }
  });
}
