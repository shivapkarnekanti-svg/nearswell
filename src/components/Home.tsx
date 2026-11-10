"use client";

import {
  IconChevronDown,
  IconCircleCheck,
  IconCircleDashed,
  IconInfoCircle,
  IconRefresh,
  IconSettings,
  IconShare3,
  IconWifiOff,
} from "@tabler/icons-react";
import { useState } from "react";
import { ago, SCOPE_LABEL } from "@/lib/client";
import { SCOPES, type Trend } from "@/lib/types";
import type { Ctx } from "./ctx";

export function Confidence({ t }: { t: Trend }) {
  return t.confidence === "confirmed" ? (
    <>
      <IconCircleCheck size={15} className="ok" aria-hidden />
      Confirmed · {t.sources.length} sources
    </>
  ) : (
    <>
      <IconCircleDashed size={15} aria-hidden />
      Emerging · 1 source
    </>
  );
}

function Skeleton() {
  return (
    <>
      {[1, 2, 3, 4].map((i) => (
        <div className="tr" key={i} aria-hidden>
          <span className="num" />
          <div className="tx">
            <div className="skb" style={{ width: "80%" }} />
            <div className="skb" style={{ width: "45%", marginTop: 8, height: 10 }} />
          </div>
        </div>
      ))}
    </>
  );
}

export function Home({ ctx }: { ctx: Ctx }) {
  const { data, saved, trends, loading, error, fetching } = ctx;
  const [all, setAll] = useState(false);
  const list = all ? trends : trends.slice(0, 5);
  const nearby = saved.scope === "nearby";
  const thin = nearby && !loading && trends.length < 5;

  return (
    <>
      <header className="top">
        <div className="row" style={{ padding: "4px 4px 0 18px", justifyContent: "space-between", alignItems: "flex-start" }}>
          <button onClick={() => ctx.go("place")} style={{ padding: "8px 0" }} aria-label={`Place: ${data?.place.name ?? "locating"}. Change place`}>
            <div className="h1">
              {data?.place.name ?? "Locating…"} <IconChevronDown size={16} aria-hidden style={{ display: "inline" }} />
            </div>
            <div className="s2">{data ? `Right now · updated ${ago(data.updatedAt)}` : "Finding trends…"}</div>
          </button>
          <div className="row">
            <button className="ib" aria-label="Refresh" onClick={ctx.refetch}>
              <IconRefresh size={20} aria-hidden className={fetching ? "skb" : undefined} />
            </button>
            <button className="ib" aria-label="Settings" onClick={() => ctx.go("settings")}>
              <IconSettings size={20} aria-hidden />
            </button>
          </div>
        </div>
        <div className="pills" role="group" aria-label="Area">
          {SCOPES.map((s) => (
            <button key={s} className="pl" aria-pressed={saved.scope === s} onClick={() => { setAll(false); ctx.update({ scope: s }); }}>
              {SCOPE_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="ar">
          <span>{data?.areaLabel ?? " "}</span>
          {nearby && (
            <button className="ul" onClick={() => ctx.openSheet("area")}>
              Adjust
            </button>
          )}
        </div>
      </header>

      <main className="body">
        {error && (
          <div className="bn er" role="alert">
            <IconWifiOff size={18} aria-hidden style={{ flex: "none" }} />
            <div>
              Can&apos;t connect. {data ? "Showing the last results. " : ""}
              <button onClick={ctx.refetch}>Retry</button>
            </div>
          </div>
        )}

        {data?.widenedFrom && (
          <div className="bn">
            <IconInfoCircle size={18} aria-hidden style={{ flex: "none" }} />
            <div>
              Not much is happening within {data.widenedFrom} km, so we&apos;re showing {data.km} km.{" "}
              <button onClick={() => ctx.setWiden(false)}>Keep {data.widenedFrom} km</button>
            </div>
          </div>
        )}
        {!ctx.widen && nearby && (
          <div className="bn">
            <IconInfoCircle size={18} aria-hidden style={{ flex: "none" }} />
            <div>
              Showing {saved.km} km only. <button onClick={() => ctx.setWiden(true)}>Widen automatically</button>
            </div>
          </div>
        )}
        {data?.partial && !error && trends.length > 0 && (
          <div className="nt">Some sources didn&apos;t respond, so this list may be thinner than usual.</div>
        )}

        {loading ? (
          <Skeleton />
        ) : (
          list.map((t, i) => (
            <button className="tr" key={t.id} onClick={() => ctx.select(t.id)}>
              <span className="num">{i + 1}</span>
              <div className="tx">
                <div className="t1">{t.title}</div>
                <div className="t2">
                  <Confidence t={t} />
                  {t.scope !== "local" && saved.scope !== "state" && saved.scope !== "country" && (
                    <span className="bd2">{t.scope === "state" ? "State" : "National"}</span>
                  )}
                  {t.distanceKm !== undefined && t.distanceKm >= 10 && <span className="bd2">{t.distanceKm} km</span>}
                </div>
              </div>
              {t.tag && <span className={`tag${t.tag === "Hot" ? " hot" : ""}`}>{t.tag}</span>}
            </button>
          ))
        )}

        {!loading && trends.length === 0 && !error && (
          <div className="nt" style={{ textAlign: "center", padding: "30px 10px" }}>
            {data?.partial ? "Some of our news sources aren't responding right now. Please try again in a minute." : "Nothing trending here yet."}{" "}
            {nearby && (
              <button className="ul lk" onClick={() => ctx.openSheet("area")}>
                Try a wider area
              </button>
            )}
          </div>
        )}

        {!loading && trends.length > 5 && (
          <button className="more" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `See all ${trends.length}`}
          </button>
        )}
        {!loading && thin && trends.length > 0 && (
          <div className="nt">Showing {trends.length} of 10. We&apos;d rather show fewer trends than pad the list.</div>
        )}
      </main>

      <div className="foot">
        <button className="pri" onClick={() => ctx.startShare("list")} disabled={loading}>
          <IconShare3 size={20} aria-hidden /> Share this list
        </button>
      </div>
    </>
  );
}
