"use client";

import { IconArrowLeft, IconExternalLink, IconFlag, IconShare3 } from "@tabler/icons-react";
import { useState } from "react";
import type { Ctx } from "./ctx";
import { Confidence } from "./Home";

export function Detail({ ctx }: { ctx: Ctx }) {
  const t = ctx.selected;
  const [more, setMore] = useState(false);

  if (!t) {
    return (
      <main className="body" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <p className="nt">That trend isn&apos;t in the list any more.</p>
        <button className="sec2" style={{ maxWidth: 220 }} onClick={ctx.back}>
          Back to trends
        </button>
      </main>
    );
  }

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", padding: "env(safe-area-inset-top) 6px 0" }}>
        <button className="ib" onClick={ctx.back} aria-label="Back">
          <IconArrowLeft size={22} aria-hidden />
        </button>
        <button className="ib" onClick={() => ctx.openSheet("report")} aria-label="Report this trend">
          <IconFlag size={20} aria-hidden />
        </button>
      </div>

      <main style={{ flex: 1 }}>
        <div style={{ padding: "0 16px 12px" }}>
          <h1 className="h1" style={{ lineHeight: 1.2, marginBottom: 8 }}>
            {t.title}
          </h1>
          <div className="t2" style={{ margin: 0 }}>
            <Confidence t={t} />
          </div>
        </div>

        <section className="sx">
          <div className="lab" style={{ marginBottom: 6 }}>
            Why it&apos;s trending
          </div>
          <p style={{ lineHeight: 1.5 }}>{t.why}</p>
        </section>

        <section className="sx">
          <div className="lab">Sources</div>
          {t.links.map((l) => (
            <a className="src" key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
              <div style={{ minWidth: 0 }}>
                <div className="sn">{l.source}</div>
                <div className="sd" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {l.title}
                </div>
              </div>
              <IconExternalLink size={18} aria-label="Opens in a new tab" style={{ color: "var(--t2)", flex: "none", marginLeft: 8 }} />
            </a>
          ))}
          {t.sources.includes("Google Trends") && (
            <div className="sd" style={{ padding: "8px 0" }}>
              Also rising in Google searches.
            </div>
          )}
        </section>

        {t.similar > 0 && (
          <section className="sx">
            <div className="row" style={{ justifyContent: "space-between", minHeight: 36, fontSize: "var(--fs-s)", color: "var(--t2)" }}>
              <span>{t.similar} similar {t.similar === 1 ? "story" : "stories"} grouped</span>
              <button className="ul lk" onClick={() => setMore(!more)}>
                {more ? "Hide" : "View"}
              </button>
            </div>
            {more && (
              <p className="nt" style={{ padding: "4px 0 0" }}>
                Shown once so the list stays varied. Outlets: {t.sources.join(", ")}.
              </p>
            )}
          </section>
        )}
      </main>

      <div className="foot">
        <button className="pri" onClick={() => ctx.startShare("one")}>
          <IconShare3 size={20} aria-hidden /> Share this trend
        </button>
        <button className="ul lk" onClick={() => ctx.openSheet("rank")} style={{ textAlign: "center", fontSize: "var(--fs-s)", padding: "4px" }}>
          How we rank trends
        </button>
      </div>
    </>
  );
}
