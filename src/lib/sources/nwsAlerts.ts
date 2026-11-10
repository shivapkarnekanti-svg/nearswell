import { cached, MINUTE } from "../cache";
import { fetchText } from "../http";
import type { Item, ItemScope } from "../types";

// US National Weather Service alerts: official, free, no key (US government data).
// https://www.weather.gov/documentation/services-web-api

const WEIGHT: Record<string, number> = { Moderate: 1.5, Severe: 2.5, Extreme: 3 };

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Where a statewide alert points when it has no office page: the NWS national alerts map. */
const ALERTS_PAGE = "https://www.weather.gov/alerts";

/** The issuing office page (properties.web) as an https weather.gov link, or "" when missing, foreign or just the homepage. */
function officePage(web: string): string {
  try {
    const u = new URL(web);
    if (!/^https?:$/.test(u.protocol) || !/(^|\.)weather\.gov$/.test(u.hostname)) return "";
    if (u.pathname.replace(/\//g, "") === "") return ""; // bare homepage, not an office page
    u.protocol = "https:";
    return u.toString();
  } catch {
    return "";
  }
}

export interface ParseOptions {
  scope?: ItemScope;
  /** Link each alert to its issuing office page (or the NWS alerts map) instead of the forecast at lat/lon (for statewide lists). */
  officeLinks?: boolean;
}

/** GeoJSON { features: [{ properties: { event, severity, areaDesc, sent } }] } to items. Minor and unknown severities are dropped. */
export function parseNwsAlerts(json: unknown, lat: number, lon: number, opts: ParseOptions = {}): Item[] {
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
      url: opts.officeLinks ? officePage(str(p.web)) || ALERTS_PAGE : link,
      source: "National Weather Service",
      kind: "event",
      scope: opts.scope ?? "local",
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

/** Active alerts across a whole US state (statewide scope). Other countries, or no state code, get []. */
export function nwsStateAlerts(lat: number, lon: number, admin1Code: string, countryCode: string, limit = 15): Promise<Item[]> {
  if (countryCode !== "US" || !/^[A-Z]{2}$/.test(admin1Code)) return Promise.resolve([]);
  return cached(`nws:state:${admin1Code}`, 5 * MINUTE, async () => {
    const body = await fetchText(`https://api.weather.gov/alerts/active?area=${admin1Code}`);
    if (!body) throw new Error("nws unavailable");
    try {
      const items = parseNwsAlerts(JSON.parse(body), lat, lon, { scope: "state", officeLinks: true });
      return items.sort((a, b) => b.weight - a.weight).slice(0, limit);
    } catch {
      throw new Error("nws returned non-JSON");
    }
  });
}
