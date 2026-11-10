import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { limitRequest } from "@/lib/ratelimit";
import { getTrends } from "@/lib/trends";
import { QuerySchema } from "@/lib/types";

// Share card: a 1080x1350 PNG, text only, built from the same filtered, cached trends as the app.
// Fonts are read once at module scope (woff is supported by Satori; woff2 is not).
const fontDir = join(process.cwd(), "node_modules", "@fontsource", "figtree", "files");
const regular = await readFile(join(fontDir, "figtree-latin-400-normal.woff"));
const medium = await readFile(join(fontDir, "figtree-latin-500-normal.woff"));

const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nearswell.app").replace(/^https?:\/\//, "");

export async function GET(request: Request) {
  const limited = limitRequest(request, "card", { limit: 20, windowMs: 60_000 });
  if (limited) return limited;
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = QuerySchema.safeParse(params);
  if (!parsed.success) return new Response("Invalid query", { status: 400 });

  const data = await getTrends(parsed.data);
  if (!data) return new Response("Not found", { status: 404 });

  const light = params.theme === "light";
  const one = params.t ? data.trends.find((t) => t.id === params.t) : undefined;
  const c = light
    ? { bg: "#FFFFFF", fg: "#1B1340", mu: "#5E5780", ac: "#5B3DF5", border: "#E4DEFF" }
    : { bg: "#5B3DF5", fg: "#FFFFFF", mu: "#D9D2FF", ac: "#FFD84D", border: "#D9D2FF" };

  const date = new Date(data.updatedAt).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const scope = parsed.data.scope;
  const area = scope === "nearby" ? `Nearby ${data.km} km` : scope[0].toUpperCase() + scope.slice(1);
  const title = scope === "state" ? data.place.admin1 || data.place.country : scope === "country" ? data.place.country : data.place.name;
  const link = `${SITE}/c/${data.place.slug}`;

  const wrap = { width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: 90, background: c.bg, color: c.fg, fontFamily: "Figtree" } as const;
  const footer = (
    <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${c.mu}`, paddingTop: 30, fontSize: 40, color: c.mu }}>
      <span>{link}</span>
      <span style={{ fontWeight: 500 }}>Nearswell</span>
    </div>
  );

  const element = one ? (
    <div style={wrap}>
      <div style={{ display: "flex", fontSize: 44, color: c.mu }}>{`Trending in ${data.place.name} · ${date}`}</div>
      <div style={{ display: "flex", fontSize: 104, fontWeight: 500, lineHeight: 1.1, marginTop: 70, lineClamp: 5 }}>{one.title}</div>
      <div style={{ display: "flex", fontSize: 52, lineHeight: 1.4, color: c.mu, marginTop: 50, flex: 1, lineClamp: 4 }}>{one.why}</div>
      {footer}
    </div>
  ) : (
    <div style={wrap}>
      <div style={{ display: "flex", fontSize: 44, color: c.mu }}>{`${date} · ${area}`}</div>
      <div style={{ display: "flex", fontSize: title.length > 8 ? 118 : 192, fontWeight: 500, lineHeight: 1.05, marginTop: 24, marginBottom: 60 }}>{title}</div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 34 }}>
        {data.trends.slice(0, 5).map((t, i) => (
          <div key={t.id} style={{ display: "flex", gap: 30, fontSize: 56, lineHeight: 1.25 }}>
            <span style={{ display: "flex", width: 56, color: c.ac, fontWeight: 500 }}>{i + 1}</span>
            <span style={{ display: "flex", flex: 1, lineClamp: 2 }}>{t.title}</span>
          </div>
        ))}
        {data.trends.length === 0 && <div style={{ display: "flex", fontSize: 56 }}>Nothing trending here yet.</div>}
      </div>
      {footer}
    </div>
  );

  return new ImageResponse(element, {
    width: 1080,
    height: 1350,
    fonts: [
      { name: "Figtree", data: regular, weight: 400, style: "normal" },
      { name: "Figtree", data: medium, weight: 500, style: "normal" },
    ],
    headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=1200" },
  });
}
