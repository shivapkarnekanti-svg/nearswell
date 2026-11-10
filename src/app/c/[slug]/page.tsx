import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { placeFromSlug, snap } from "@/lib/geo";
import { getTrends } from "@/lib/trends";

// Public, shareable page for a place: what a person lands on after tapping a Nearswell link.
// Server-rendered from the same cached, filtered trends as the app.
type Props = PageProps<"/c/[slug]">;

function query(p: { lat: number; lon: number }) {
  return { lat: snap(p.lat), lon: snap(p.lon), scope: "city" as const, km: 25, sensitive: "show" as const, widen: "1" as const };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const place = placeFromSlug(slug);
  if (!place) return { title: "Place not found" };
  const q = query(place);
  const img = `/api/card?lat=${q.lat}&lon=${q.lon}&scope=city&km=25`;
  const title = `What's rising in ${place.name}`;
  return {
    title,
    description: `Top local trends for ${place.name}${place.admin1 ? `, ${place.admin1}` : ""}, updated through the day.`,
    openGraph: { title, images: [{ url: img, width: 1080, height: 1350 }] },
    twitter: { card: "summary_large_image", title, images: [img] },
  };
}

export default async function PlacePage({ params }: Props) {
  const { slug } = await params;
  const place = placeFromSlug(slug);
  if (!place) notFound();
  const q = query(place);
  const data = await getTrends(q);

  return (
    <div className="app">
      <header className="top" style={{ padding: "calc(20px + env(safe-area-inset-top)) 18px 16px" }}>
        <div className="s2" style={{ marginTop: 0 }}>Nearswell</div>
        <h1 className="h1" style={{ marginTop: 6 }}>{place.name}</h1>
        <div className="s2">{[place.admin1, place.country].filter(Boolean).join(", ")}</div>
      </header>

      <main className="body">
        {(data?.trends ?? []).map((t, i) => (
          <div className="tr" key={t.id}>
            <span className="num">{i + 1}</span>
            <div className="tx">
              <div className="t1">{t.title}</div>
              <div className="t2">
                {t.confidence === "confirmed" ? `Confirmed · ${t.sources.length} sources` : "Emerging · 1 source"}
              </div>
            </div>
            {t.tag && <span className={`tag${t.tag === "Hot" ? " hot" : ""}`}>{t.tag}</span>}
          </div>
        ))}
        {!data?.trends.length && <p className="nt" style={{ textAlign: "center", padding: 30 }}>Nothing trending here yet.</p>}
      </main>

      <div className="foot">
        <Link className="pri" href={`/?lat=${q.lat}&lon=${q.lon}&scope=city`}>
          Open in Nearswell
        </Link>
        <p className="nt" style={{ textAlign: "center" }}>See trends near you, from your radius to your country.</p>
      </div>
    </div>
  );
}
