"use client";

import { IconCircleCheck, IconMapPin, IconMinus, IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { SCOPE_LABEL } from "@/lib/client";
import { SCOPES, type Scope } from "@/lib/types";
import type { Ctx } from "./ctx";

function Overlay({ onClose, label, children }: { onClose: () => void; label: string; children: React.ReactNode }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {children}
      </div>
    </div>
  );
}

function coverage(km: number): string {
  if (km < 10) return "Limited coverage · fewer towns";
  if (km < 50) return "Good coverage";
  return "Wide area · results feel less local";
}

export function AreaSheet({ ctx, inSettings }: { ctx: Ctx; inSettings: boolean }) {
  const [scope, setScope] = useState<Scope>(ctx.saved.scope);
  const [km, setKm] = useState(ctx.saved.km);
  const bump = (d: number) => setKm((k) => Math.max(1, Math.min(100, k + d)));

  return (
    <Overlay onClose={ctx.closeSheet} label={inSettings ? "Default area" : "Choose your area"}>
      <h2 className="sh">{inSettings ? "Default area" : "Choose your area"}</h2>
      <div className="pills lt" role="group" aria-label="Area" style={{ padding: 0 }}>
        {SCOPES.map((s) => (
          <button key={s} className="pl" aria-pressed={scope === s} onClick={() => setScope(s)}>
            {SCOPE_LABEL[s]}
          </button>
        ))}
      </div>

      {scope === "nearby" ? (
        <>
          <div className="row" style={{ gap: 8 }}>
            <button className="sec2" style={{ width: 44, flex: "none" }} aria-label="Decrease radius" onClick={() => bump(-5)}>
              <IconMinus size={18} aria-hidden />
            </button>
            <div style={{ flex: 1, textAlign: "center" }} aria-live="polite">
              <span style={{ fontSize: "var(--fs-xx)", fontWeight: 500, lineHeight: 1 }}>{km}</span>
              <span style={{ color: "var(--t2)" }}> km</span>
            </div>
            <button className="sec2" style={{ width: 44, flex: "none" }} aria-label="Increase radius" onClick={() => bump(5)}>
              <IconPlus size={18} aria-hidden />
            </button>
          </div>
          <input type="range" min={1} max={100} step={1} value={km} onChange={(e) => setKm(Number(e.target.value))} aria-label="Radius in kilometres" style={{ width: "100%" }} />
          <p className="nt">
            <IconCircleCheck size={14} className="ok" aria-hidden style={{ display: "inline" }} /> {coverage(km)}
            <br />
            Nearby uses news. Search trends are only available for state and country.
          </p>
        </>
      ) : (
        <p className="nt">
          {scope === "city" ? "Trends for the city, from news and local feeds." : scope === "state" ? "Trends for the whole state, including search trends." : "Trends for the whole country, including search trends."}
        </p>
      )}

      {!inSettings && (
        <div className="row" style={{ justifyContent: "space-between", borderTop: "0.5px solid var(--bd)", paddingTop: 10, fontSize: "var(--fs-s)", color: "var(--t2)" }}>
          <span>
            <IconMapPin size={14} aria-hidden style={{ display: "inline" }} /> {ctx.data?.place.name ?? "Your place"}
          </span>
          <button className="ul lk" onClick={() => ctx.go("place")}>
            Change
          </button>
        </div>
      )}

      <button
        className="pri"
        onClick={() => {
          ctx.update({ scope, km });
          ctx.setWiden(true);
          ctx.closeSheet();
          if (inSettings) ctx.toast("Default area saved");
        }}
      >
        {inSettings ? "Save as default" : "Show trends"}
      </button>
    </Overlay>
  );
}

const REASONS = ["Adult or explicit content", "Spam or misleading", "Not relevant to this area", "Something else"];

export function ReportSheet({ ctx }: { ctx: Ctx }) {
  return (
    <Overlay onClose={ctx.closeSheet} label="Report this trend">
      <h2 className="sh">Report this trend</h2>
      {REASONS.map((r) => (
        <button
          className="srow"
          key={r}
          onClick={() => {
            const id = ctx.selected?.id;
            ctx.closeSheet();
            if (id) {
              ctx.update({ hidden: [...ctx.saved.hidden, id] });
              ctx.toast("Thanks. We hid this trend for you.", id);
            }
            ctx.go("home");
          }}
        >
          <span className="sn">{r}</span>
        </button>
      ))}
      <button className="sec2" onClick={ctx.closeSheet}>
        Cancel
      </button>
    </Overlay>
  );
}

export function RankSheet({ ctx }: { ctx: Ctx }) {
  return (
    <Overlay onClose={ctx.closeSheet} label="How we rank trends">
      <h2 className="sh">How we rank trends</h2>
      <p style={{ lineHeight: 1.5 }}>
        We gather public news, local feeds, and search trends for your area. Duplicate stories are grouped into one trend. Trends rank by how recent they are, how many independent
        outlets report them, and how close to you they happened. A trend with one source is marked Emerging.
      </p>
      <button className="pri" onClick={ctx.closeSheet}>
        Got it
      </button>
    </Overlay>
  );
}

export function PermSheet({ ctx, onContinue }: { ctx: Ctx; onContinue: () => void }) {
  return (
    <Overlay onClose={ctx.closeSheet} label="Use your location">
      <h2 className="sh">Use your location?</h2>
      <p style={{ lineHeight: 1.5 }}>
        Next, your browser will ask for permission. Nearswell uses your location to find trends near you, rounds it to the nearest town, and never stores it.
      </p>
      <button className="pri" onClick={onContinue}>
        Continue
      </button>
      <button className="sec2" onClick={ctx.closeSheet}>
        Not now
      </button>
    </Overlay>
  );
}
