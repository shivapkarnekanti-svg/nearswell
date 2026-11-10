"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_SAVED, fetchTrends, loadSaved, persist, type Saved, type TrendsArgs } from "@/lib/client";
import { snap } from "@/lib/snap";
import { SCOPES, type Scope } from "@/lib/types";
import type { Ctx, Screen, Sheet } from "./ctx";
import { Detail } from "./Detail";
import { Home } from "./Home";
import { PlacePicker, Welcome } from "./Place";
import { Settings } from "./Settings";
import { Share } from "./Share";
import { AreaSheet, PermSheet, RankSheet, ReportSheet } from "./Sheets";

export function App() {
  const [saved, setSaved] = useState<Saved>(DEFAULT_SAVED);
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [from, setFrom] = useState<Screen>("home");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shareMode, setShareMode] = useState<"list" | "one">("list");
  const [widen, setWiden] = useState(true);
  const [denied, setDenied] = useState(false);
  const [toastState, setToastState] = useState<{ msg: string; undoId?: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load saved settings once, and let a shared link (?lat=&lon=&scope=) override the place.
  // The guard matters: React runs effects twice in development, and the second run would see
  // the URL after we have already cleaned it.
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const s = loadSaved();
    const p = new URLSearchParams(window.location.search);
    const lat = Number(p.get("lat"));
    const lon = Number(p.get("lon"));
    if (p.has("lat") && p.has("lon") && Number.isFinite(lat) && Number.isFinite(lon)) {
      s.place = { lat: snap(lat), lon: snap(lon) };
      const sc = p.get("scope") as Scope | null;
      if (sc && (SCOPES as readonly string[]).includes(sc)) s.scope = sc;
      window.history.replaceState(null, "", "/");
    }
    setSaved(s);
    setScreen(s.place ? "home" : "welcome");
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    persist(saved);
    document.documentElement.setAttribute("data-theme", saved.ap);
  }, [saved, ready]);

  const update = useCallback((patch: Partial<Saved>) => setSaved((s) => ({ ...s, ...patch })), []);

  const args: TrendsArgs | null = saved.place
    ? { lat: saved.place.lat, lon: saved.place.lon, scope: saved.scope, km: saved.km, sensitive: saved.sensitive, widen }
    : null;

  const query = useQuery({
    queryKey: ["trends", args],
    queryFn: ({ signal }) => fetchTrends(args as TrendsArgs, signal),
    enabled: ready && args !== null,
    placeholderData: keepPreviousData,
  });

  const trends = useMemo(() => {
    const all = query.data?.trends ?? [];
    return all
      .filter((t) => !saved.hidden.includes(t.id))
      .filter((t) => {
        const hasNews = t.sources.some((s) => s !== "Google Trends");
        const hasSearch = t.sources.includes("Google Trends");
        return (saved.news && hasNews) || (saved.search && hasSearch);
      });
  }, [query.data, saved.hidden, saved.news, saved.search]);

  const selected = useMemo(() => trends.find((t) => t.id === selectedId) ?? null, [trends, selectedId]);

  const toast = useCallback((msg: string, undoId?: string) => {
    setToastState({ msg, undoId });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState(null), 3500);
  }, []);

  const go = useCallback((s: Screen) => {
    setScreen(s);
    window.scrollTo(0, 0);
  }, []);

  const back = useCallback(() => {
    setSheet(null);
    setScreen((cur) => (cur === "share" ? from : cur === "place" ? (saved.place ? "home" : "welcome") : "home"));
    window.scrollTo(0, 0);
  }, [from, saved.place]);

  const pickPlace = useCallback(
    (lat: number, lon: number) => {
      setSaved((s) => ({ ...s, place: { lat: snap(lat), lon: snap(lon) }, scope: "nearby" }));
      setWiden(true);
      setDenied(false);
      setSheet(null);
      setScreen("home");
    },
    [],
  );

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setSheet(null);
      setDenied(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pickPlace(pos.coords.latitude, pos.coords.longitude);
        toast("Showing trends near you");
      },
      () => {
        setSheet(null);
        setDenied(true);
      },
      { timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  }, [pickPlace, toast]);

  const ctx: Ctx = {
    saved,
    update,
    args,
    data: query.data,
    loading: query.isPending && args !== null,
    fetching: query.isFetching,
    error: query.isError,
    refetch: () => void query.refetch(),
    trends,
    selected,
    select: (id) => {
      setSelectedId(id);
      go("detail");
    },
    shareMode,
    denied,
    widen,
    setWiden,
    go,
    back,
    openSheet: setSheet,
    closeSheet: () => setSheet(null),
    startShare: (mode) => {
      setFrom(screen);
      setShareMode(mode);
      go("share");
    },
    toast,
    locate: () => setSheet("perm"),
    pickPlace,
  };

  if (!ready) return <div className="app" aria-busy="true" />;

  return (
    <div className="app">
      {screen === "welcome" && <Welcome ctx={ctx} />}
      {screen === "home" && <Home ctx={ctx} />}
      {screen === "detail" && <Detail ctx={ctx} />}
      {screen === "share" && <Share ctx={ctx} />}
      {screen === "place" && <PlacePicker ctx={ctx} />}
      {screen === "settings" && <Settings ctx={ctx} />}

      {sheet === "area" && <AreaSheet ctx={ctx} inSettings={screen === "settings"} />}
      {sheet === "report" && <ReportSheet ctx={ctx} />}
      {sheet === "rank" && <RankSheet ctx={ctx} />}
      {sheet === "perm" && <PermSheet ctx={ctx} onContinue={requestLocation} />}

      {toastState && (
        <div className="toast" role="status">
          <span>{toastState.msg}</span>
          {toastState.undoId && (
            <button
              onClick={() => {
                update({ hidden: saved.hidden.filter((h) => h !== toastState.undoId) });
                setToastState(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
