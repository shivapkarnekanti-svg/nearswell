"use client";

import { IconCopy, IconDownload, IconShare3, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { cardUrl, SCOPE_LABEL, type TrendsArgs } from "@/lib/client";
import { SCOPES, type Scope } from "@/lib/types";
import type { Ctx } from "./ctx";

export function Share({ ctx }: { ctx: Ctx }) {
  const one = ctx.shareMode === "one" ? ctx.selected : null;
  const [scope, setScope] = useState<Scope>(ctx.saved.scope);
  const [light, setLight] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ctx.args || !ctx.data) return null;

  const args: TrendsArgs = { ...ctx.args, scope };
  const img = cardUrl(args, { light, trendId: one?.id });
  const link = `${window.location.origin}/c/${ctx.data.place.slug}`;
  const text = one ? `${one.title} is trending in ${ctx.data.place.name}` : `What's rising in ${ctx.data.place.name}`;

  async function blob(): Promise<Blob> {
    const res = await fetch(img);
    if (!res.ok) throw new Error("card failed");
    return res.blob();
  }

  async function share() {
    setBusy(true);
    try {
      const file = new File([await blob()], "nearswell.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Nearswell", text, url: link });
      } else if (navigator.share) {
        await navigator.share({ title: "Nearswell", text, url: link });
      } else {
        await navigator.clipboard.writeText(link);
        ctx.toast("Link copied");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        try {
          await navigator.clipboard.writeText(link);
          ctx.toast("Couldn't open sharing. Link copied instead");
        } catch {
          ctx.toast("Couldn't share. Try Copy link");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      ctx.toast("Link copied");
    } catch {
      ctx.toast("Couldn't copy. Select the link manually");
    }
  }

  async function save() {
    try {
      const url = URL.createObjectURL(await blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `nearswell-${ctx.data?.place.slug ?? "card"}.png`;
      a.click();
      URL.revokeObjectURL(url);
      ctx.toast("Image saved");
    } catch {
      ctx.toast("Couldn't save the image");
    }
  }

  return (
    <>
      <div className="row" style={{ padding: "env(safe-area-inset-top) 6px 0" }}>
        <button className="ib" onClick={ctx.back} aria-label="Close">
          <IconX size={22} aria-hidden />
        </button>
        <h1 className="sh">{one ? "Share this trend" : "Share this list"}</h1>
      </div>

      <main className="body" style={{ alignItems: "stretch" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="cardimg" src={img} alt={one ? `Share card for ${one.title}` : `Share card with the top trends in ${ctx.data.place.name}`} />

        {!one && (
          <div className="pills lt" role="group" aria-label="Card area" style={{ padding: 0, justifyContent: "center" }}>
            {SCOPES.map((s) => (
              <button key={s} className="pl" aria-pressed={scope === s} onClick={() => setScope(s)}>
                {SCOPE_LABEL[s]}
              </button>
            ))}
          </div>
        )}

        <button className="srow" style={{ border: "none" }} onClick={() => setLight(!light)} role="switch" aria-checked={light}>
          <span className="sn">Light card</span>
          <span className={`tg${light ? " on" : ""}`} />
        </button>
        <p className="nt" style={{ textAlign: "center" }}>
          Text only. Shows the place name, never your exact location.
        </p>
      </main>

      <div className="foot">
        <button className="pri" onClick={share} disabled={busy}>
          <IconShare3 size={20} aria-hidden /> Share
        </button>
        <div className="two">
          <button className="sec2" onClick={copy}>
            <IconCopy size={18} aria-hidden /> Copy link
          </button>
          <button className="sec2" onClick={save}>
            <IconDownload size={18} aria-hidden /> Save image
          </button>
        </div>
      </div>
    </>
  );
}
