import { limitRequest } from "@/lib/ratelimit";
import { getTrends } from "@/lib/trends";
import { QuerySchema } from "@/lib/types";

export async function GET(request: Request) {
  const limited = limitRequest(request, "trends", { limit: 30, windowMs: 60_000 });
  if (limited) return limited;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = QuerySchema.safeParse(params);
  if (!parsed.success) {
    return Response.json({ error: "Invalid query", issues: parsed.error.issues.map((i) => i.message) }, { status: 400 });
  }
  const data = await getTrends(parsed.data);
  if (!data) return Response.json({ error: "No place found near that position" }, { status: 404 });
  return Response.json(data, {
    headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=1200" },
  });
}
