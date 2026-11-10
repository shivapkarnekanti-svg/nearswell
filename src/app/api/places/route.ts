import { limitRequest } from "@/lib/ratelimit";
import { searchPlaces, slugOf } from "@/lib/geo";

export async function GET(request: Request) {
  const limited = limitRequest(request, "places", { limit: 60, windowMs: 60_000 });
  if (limited) return limited;
  const q = new URL(request.url).searchParams.get("q") ?? "";
  const places = searchPlaces(q.slice(0, 60)).map((p) => ({
    name: p.name,
    admin1: p.admin1,
    admin1Code: p.admin1Code,
    country: p.country,
    countryCode: p.countryCode,
    lat: Math.round(p.lat * 20) / 20,
    lon: Math.round(p.lon * 20) / 20,
    slug: slugOf(p),
  }));
  return Response.json({ places }, { headers: { "cache-control": "public, s-maxage=86400" } });
}
