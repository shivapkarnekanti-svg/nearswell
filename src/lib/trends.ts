import { cached, MINUTE } from "./cache";
import { nearestPlace, slugOf, snap } from "./geo";
import { clusterItems } from "./pipeline/cluster";
import { filterItems, moderateRemote } from "./pipeline/filter";
import { rankTrends } from "./pipeline/rank";
import { gather } from "./sources";
import type { Place, Scope, Trend, TrendsQuery, TrendsResponse } from "./types";

const WIDEN_TO_KM = 60;
const MIN_TRENDS = 5;

async function run(place: Place, scope: Scope, km: number, hideSensitive: boolean) {
  const { items, used, failed } = await gather(place, scope, km);
  const safe = await moderateRemote(filterItems(items, { hideSensitive }));
  let clusters = clusterItems(safe);
  // A state-wide search trend with no local story behind it is not "near" anyone: keep it out of
  // Nearby and City lists. (If local news mentions it, the cluster already counts as local.)
  if (scope === "nearby" || scope === "city") {
    clusters = clusters.filter((c) => c.some((i) => i.scope === "local"));
  }
  const trends: Trend[] = rankTrends(clusters, 10);
  return { trends, used, failed };
}

function areaLabel(place: Place, scope: Scope, km: number): string {
  if (scope === "nearby") return `Within ${km} km`;
  if (scope === "city") return `${place.name} city limits`;
  if (scope === "state") return `All of ${place.admin1 || place.country}`;
  return place.country;
}

const PARTIAL_TTL_MS = 60_000;

/** Top trends for a position and scope. Cached per ~5 km cell so many users cost one fetch. */
export function getTrends(q: TrendsQuery): Promise<TrendsResponse | null> {
  const lat = snap(q.lat);
  const lon = snap(q.lon);
  const key = `trends:${lat}:${lon}:${q.scope}:${q.km}:${q.sensitive}:${q.widen}`;
  // A result missing a source is kept for a minute only, so a transient failure heals quickly.
  return cached(key, (r) => (r?.partial ? PARTIAL_TTL_MS : 15 * MINUTE), async () => {
    const place = nearestPlace(lat, lon);
    if (!place) return null;

    const hide = q.sensitive === "hide";
    let km = q.km;
    let widenedFrom: number | undefined;
    let result = await run(place, q.scope, km, hide);

    // Thin data: widen the radius once and say so, rather than showing a near-empty list.
    if (q.widen === "1" && q.scope === "nearby" && result.trends.length < MIN_TRENDS && km < WIDEN_TO_KM) {
      const wider = await run(place, q.scope, WIDEN_TO_KM, hide);
      if (wider.trends.length > result.trends.length) {
        widenedFrom = km;
        km = WIDEN_TO_KM;
        result = wider;
      }
    }

    return {
      place: {
        name: place.name,
        admin1: place.admin1,
        admin1Code: place.admin1Code,
        country: place.country,
        countryCode: place.countryCode,
        slug: slugOf(place),
      },
      scope: q.scope,
      km,
      widenedFrom,
      areaLabel: areaLabel(place, q.scope, km),
      trends: result.trends,
      updatedAt: new Date().toISOString(),
      sourcesUsed: result.used,
      failedSources: result.failed,
      partial: result.failed.length > 0,
    };
  });
}
