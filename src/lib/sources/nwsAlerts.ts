import { cached, MINUTE } from "../cache";
import { fetchText } from "../http";
import type { Item } from "../types";

// US National Weather Service alerts: official, free, no key (US government data).
// https://www.weather.gov/documentation/services-web-api

const WEIGHT: Record<string, number> = { Moderate: 1.5, Severe: 2.5, Extreme: 3 };

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** GeoJSON { features: [{ properties: { event, severity, areaDesc, sent } }] } to items. Minor and unknown severities are dropped. */
export function parseNwsAlerts(json: unknown, lat: number, lon: number): Item[] {
  const features = asRecord(json).features;
  if (!Array.isArray(features)) return [];
  const link = `https://forecast.weather.gov/MapClick.php?lat=${lat}&lon=${lon}`;
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const f of features) {
    const p = asRecord(asRecord(f).properties);
    const event = str(p.event);
    const weight = WEIGHT[str(p.severity)];
    if (!event || !weight) continue;
    const areas = str(p.areaDesc)
      .split(";")
      .map((a) => a.trim())
      .filter(Boolean);
    const where = areas.slice(0, 2).join(", ") + (areas.length > 2 ? ` +${areas.length - 2} more` : "");
    const title = where ? `${event} for ${where}` : event;
    if (seen.has(title)) continue;
    seen.add(title);
    const sent = Date.parse(str(p.sent) || str(p.effective));
    items.push({
      title,
      url: link,
      source: "National Weather Service",
      kind: "event",
      scope: "local",
      publishedAt: Number.isFinite(sent) ? sent : undefined,
      weight,
    });
  }
  return items;
}

/** Active weather alerts at a point. US only: other countries get []. */
export function nwsAlerts(lat: number, lon: number, countryCode: string): Promise<Item[]> {
  if (countryCode !== "US") return Promise.resolve([]);
  // The API accepts at most 4 decimals; position is already rounded to roughly 5 km upstream.
  const la = Math.round(lat * 1e4) / 1e4;
  const lo = Math.round(lon * 1e4) / 1e4;
  return cached(`nws:${la},${lo}`, 5 * MINUTE, async () => {
    const body = await fetchText(`https://api.weather.gov/alerts/active?point=${la},${lo}`);
    if (!body) throw new Error("nws unavailable");
    try {
      return parseNwsAlerts(JSON.parse(body), la, lo);
    } catch {
      throw new Error("nws returned non-JSON");
    }
  });
}
