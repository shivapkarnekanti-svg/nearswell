"use client";

import {
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconListNumbers,
  IconLock,
  IconMapPin,
  IconMapPinOff,
  IconShieldCheck,
  IconWaveSine,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import type { Ctx } from "./ctx";

export function Welcome({ ctx }: { ctx: Ctx }) {
  return (
    <div className="wl">
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 14 }}>
        <div style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(255,255,255,.16)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <IconWaveSine size={32} aria-hidden />
        </div>
        <h1 style={{ fontSize: "var(--fs-xx)", fontWeight: 500, lineHeight: 1.1 }}>Nearswell</h1>
        <p style={{ fontSize: "var(--fs-l)", lineHeight: 1.25, color: "var(--hd2)" }}>What&apos;s rising near you</p>
        <ul style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10, fontSize: "var(--fs-s)", color: "var(--hd2)", lineHeight: 1.4, listStyle: "none", padding: 0 }}>
          <li><IconListNumbers size={16} aria-hidden style={{ display: "inline", marginRight: 6 }} />Top trends for your area, ranked</li>
          <li><IconAdjustmentsHorizontal size={16} aria-hidden style={{ display: "inline", marginRight: 6 }} />Zoom from your radius to your country</li>
          <li><IconShieldCheck size={16} aria-hidden style={{ display: "inline", marginRight: 6 }} />Family-safe, always</li>
        </ul>
      </div>

      {ctx.denied && (
        <div className="bn" style={{ marginBottom: 10 }} role="alert">
          <IconMapPinOff size={18} aria-hidden style={{ flex: "none" }} />
          <div>Location is off. Search for a place, or turn it on in your browser&apos;s site settings.</div>
        </div>
      )}
      <button className="wb" onClick={ctx.locate}>
        <IconMapPin size={20} aria-hidden /> Use my location
      </button>
      <button className="wb alt" onClick={() => ctx.go("place")}>
        Search a place
      </button>
      <p style={{ textAlign: "center", fontSize: "var(--fs-s)", color: "var(--hd2)", marginTop: 6, lineHeight: 1.4 }}>
        <IconLock size={14} aria-hidden style={{ display: "inline" }} /> We round your location to the nearest town and don&apos;t store it.
      </p>
    </div>
  );
}

interface Found {
  name: string;
  admin1: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  slug: string;
}

export function PlacePicker({ ctx }: { ctx: Ctx }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Found[]>([]);
  const [searched, setSearched] = useState(false);

  const active = q.trim().length >= 2;

  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal });
        const json = (await res.json()) as { places: Found[] };
        setResults(json.places);
        setSearched(true);
      } catch {
        /* aborted or offline: keep what is shown */
      }
    }, 200);
    return () => {
      clearTimeout(id);
      ctl.abort();
    };
  }, [q, active]);

  const shown = active ? results : [];
  const didSearch = active && searched;

  return (
    <>
      <div className="row" style={{ padding: "env(safe-area-inset-top) 6px 0" }}>
        <button className="ib" onClick={ctx.back} aria-label="Back">
          <IconArrowLeft size={22} aria-hidden />
        </button>
        <h1 className="sh">Choose a place</h1>
      </div>

      <main className="body" style={{ gap: 10 }}>
        <input
          className="in"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Austin, Texas"
          aria-label="Search a place"
          autoFocus
        />
        {ctx.denied && (
          <div className="bn" role="alert">
            <IconMapPinOff size={18} aria-hidden style={{ flex: "none" }} />
            <div>Location is off. Search for a place, or turn it on in your browser&apos;s site settings.</div>
          </div>
        )}
        {shown.map((p) => (
          <button className="srow" key={p.slug} onClick={() => ctx.pickPlace(p.lat, p.lon)}>
            <span className="sn">{[p.name, p.admin1].filter(Boolean).join(", ")}</span>
            <span className="sd">{p.country}</span>
          </button>
        ))}
        {didSearch && shown.length === 0 && <p className="nt" style={{ padding: "14px 4px" }}>No places match. Try a city, state, or country.</p>}
        {!didSearch && <p className="nt">Search any town or city with more than 5,000 people.</p>}
      </main>

      <div className="foot">
        <button className="pri" onClick={ctx.locate}>
          <IconMapPin size={20} aria-hidden /> Use my location
        </button>
        <p className="nt" style={{ textAlign: "center" }}>
          <IconLock size={14} aria-hidden style={{ display: "inline" }} /> We round your location to the nearest town and don&apos;t store it.
        </p>
      </div>
    </>
  );
}
