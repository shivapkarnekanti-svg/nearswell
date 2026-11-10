import { placesWithin } from "../geo";
import type { Item, Place, Scope } from "../types";
import { gdeltArticles } from "./gdelt";
import { googleNewsGeo, googleNewsTop } from "./googleNews";
import { googleTrends } from "./googleTrends";
import { licensedNewsGeo, licensedNewsTop } from "./licensedNews";
import { localFeeds } from "./localFeeds";
import { nwsAlerts, nwsStateAlerts } from "./nwsAlerts";
import { ticketmasterEvents } from "./ticketmaster";

export interface GatherResult {
  items: Item[];
  used: string[];
  failed: string[];
}

interface Job {
  name: string;
  run: Promise<Item[]>;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
}

const cityQuery = (p: Pick<Place, "name" | "admin1Code" | "countryCode">) =>
  p.countryCode === "US" && p.admin1Code ? `${p.name}, ${p.admin1Code}` : p.name;

/** Pick sources for a scope and fetch them in parallel. A failed source never fails the request. */
export async function gather(place: Place, scope: Scope, km: number): Promise<GatherResult> {
  const cc = place.countryCode;
  const stateGeo = cc === "US" && place.admin1Code ? `US-${place.admin1Code}` : null;
  const jobs: Job[] = [];
  // Each news job returns [] when its source is switched off, so listing both is safe.
  const newsGeo = (q: string, s: "state" | "local", dist?: number, withLicensed = true) => {
    if (withLicensed) jobs.push({ name: "news-api", run: licensedNewsGeo(q, cc, s, dist) });
    jobs.push({ name: "google-news", run: googleNewsGeo(q, cc, s, dist) });
  };
  const gt = (geo: string, s: "state" | "national") => ({ name: "google-trends", run: googleTrends(geo, s) });

  if (scope === "country") {
    jobs.push(gt(cc, "national"));
    jobs.push({ name: "news-api", run: licensedNewsTop(cc) });
    jobs.push({ name: "google-news", run: googleNewsTop(cc) });
  } else if (scope === "state") {
    if (stateGeo) jobs.push(gt(stateGeo, "state"));
    const region = place.admin1 || place.country;
    newsGeo(region, "state");
    jobs.push({ name: "local-feeds", run: localFeeds(place, "state", km) });
    jobs.push({ name: "weather-alerts", run: nwsStateAlerts(place.lat, place.lon, place.admin1Code, cc) });
    jobs.push({ name: "gdelt", run: gdeltArticles(`"${region}" ${place.admin1 ? place.country : ""}`.trim(), "state", 25, region) });
  } else if (scope === "city") {
    newsGeo(cityQuery(place), "local");
    jobs.push({ name: "local-feeds", run: localFeeds(place, "city", km) });
    jobs.push({ name: "weather-alerts", run: nwsAlerts(place.lat, place.lon, cc) });
    jobs.push({ name: "ticketmaster", run: ticketmasterEvents(place.lat, place.lon, 25) });
    jobs.push({ name: "gdelt", run: gdeltArticles(`"${place.name}" ${place.admin1 || place.country}`, "local", 25, place.name) });
  } else {
    // nearby: the town itself plus the biggest towns inside the radius
    const towns = [place, ...placesWithin(place.lat, place.lon, km, 5000, 6)].filter(
      (t, i, all) => all.findIndex((o) => o.name === t.name && o.admin1Code === t.admin1Code) === i,
    );
    towns.slice(0, 6).forEach((t, i) => {
      const dist = t.name === place.name ? 0 : Math.round(t.distanceKm ?? 0);
      // paid news APIs meter requests, so they only get the three biggest towns
      newsGeo(cityQuery(t), "local", dist, i < 3);
    });
    jobs.push({ name: "gdelt", run: gdeltArticles(`"${place.name}" ${place.admin1 || place.country}`, "local", 25, place.name) });
    jobs.push({ name: "local-feeds", run: localFeeds(place, "nearby", km) });
    jobs.push({ name: "weather-alerts", run: nwsAlerts(place.lat, place.lon, cc) });
    jobs.push({ name: "ticketmaster", run: ticketmasterEvents(place.lat, place.lon, km) });
    // a few state-level search trends give context ("State" badge) without crowding out local news
    if (stateGeo) jobs.push({ name: "google-trends", run: googleTrends(stateGeo, "state").then((i) => i.slice(0, 4)) });
  }

  const settled = await Promise.allSettled(jobs.map((j) => withTimeout(j.run, 25_000)));
  const items: Item[] = [];
  const used = new Set<string>();
  const failed = new Set<string>();
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") {
      if (r.value.length) used.add(jobs[i].name);
      items.push(...r.value);
    } else {
      failed.add(jobs[i].name);
    }
  });
  return { items, used: [...used], failed: [...failed] };
}
