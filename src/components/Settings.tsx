"use client";

import { IconArrowLeft, IconChevronRight, IconLock } from "@tabler/icons-react";
import Link from "next/link";
import { SCOPE_LABEL, type Appearance } from "@/lib/client";
import type { Ctx } from "./ctx";

const AP: Appearance[] = ["system", "light", "dark"];
const AP_LABEL: Record<Appearance, string> = { system: "Follow phone", light: "Light", dark: "Dark" };

function Toggle({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="srow" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span>
        <span className="sn" style={{ display: "block" }}>{label}</span>
        {sub && <span className="sd">{sub}</span>}
      </span>
      <span className={`tg${on ? " on" : ""}`} />
    </button>
  );
}

export function Settings({ ctx }: { ctx: Ctx }) {
  const { saved } = ctx;
  return (
    <>
      <header className="top" style={{ paddingBottom: 6 }}>
        <div className="row" style={{ padding: "0 8px" }}>
          <button className="ib" onClick={ctx.back} aria-label="Back">
            <IconArrowLeft size={22} aria-hidden />
          </button>
          <h1 className="h1" style={{ fontSize: "var(--fs-l)" }}>Settings</h1>
        </div>
      </header>

      <main className="body" style={{ gap: 0 }}>
        <button className="srow" onClick={() => ctx.openSheet("area")}>
          <span className="sn">Default area</span>
          <span className="sd">
            {SCOPE_LABEL[saved.scope]}
            {saved.scope === "nearby" ? ` · ${saved.km} km` : ""} <IconChevronRight size={14} aria-hidden style={{ display: "inline" }} />
          </span>
        </button>
        <button className="srow" onClick={() => ctx.update({ ap: AP[(AP.indexOf(saved.ap) + 1) % AP.length] })}>
          <span className="sn">Appearance</span>
          <span className="sd">
            {AP_LABEL[saved.ap]} <IconChevronRight size={14} aria-hidden style={{ display: "inline" }} />
          </span>
        </button>

        <div className="lab" style={{ margin: "16px 0 2px 4px" }}>What to include</div>
        <Toggle label="News" on={saved.news} onChange={(v) => ctx.update({ news: v })} />
        <Toggle label="Search trends" sub="From Google Trends, state and country" on={saved.search} onChange={(v) => ctx.update({ search: v })} />

        <div className="lab" style={{ margin: "16px 0 2px 4px" }}>Content filters</div>
        <Toggle label="Hide sensitive news" sub="Graphic crime and violence" on={saved.sensitive} onChange={(v) => ctx.update({ sensitive: v })} />
        <button className="srow" onClick={() => ctx.toast("This filter is always on")}>
          <span>
            <span className="sn" style={{ display: "block" }}>Family-safe filter</span>
            <span className="sd">Adult content and self-harm topics are always blocked</span>
          </span>
          <span className="tag">
            <IconLock size={13} aria-hidden style={{ display: "inline" }} /> Always on
          </span>
        </button>

        <button className="srow" onClick={() => ctx.openSheet("rank")} style={{ marginTop: 16 }}>
          <span className="sn">How we rank trends</span>
          <IconChevronRight size={14} aria-hidden style={{ color: "var(--t2)" }} />
        </button>
        <Link className="srow" href="/privacy">
          <span className="sn">Privacy and data</span>
          <IconChevronRight size={14} aria-hidden style={{ color: "var(--t2)" }} />
        </Link>
        <p className="nt" style={{ textAlign: "center", padding: "16px 0 4px" }}>Nearswell 0.1</p>
      </main>
    </>
  );
}
