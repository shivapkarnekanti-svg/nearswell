// Fetch every feed in data/feeds.json and report status, item count and newest-item age.
// Exit code 1 if any feed is dead (non-2xx, timeout, network error), has 0 items, or is stale (newest item older than 30 days).
import { readFile } from "node:fs/promises";
import { XMLParser } from "fast-xml-parser";

// A feed whose newest item is older than this is frozen or abandoned. Override: --max-age-days=N.
const MAX_AGE_DAYS = Number(process.argv.find((a) => a.startsWith("--max-age-days="))?.split("=")[1]) || 30;
const TIMEOUT_MS = 15_000;
const CONCURRENCY = 4;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Nearswell-feedcheck/0.1";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", parseTagValue: false, trimValues: true });
const arr = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const str = (v) => (v && typeof v === "object" ? String(v["#text"] ?? "") : String(v ?? ""));

function age(ms) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60_000));
  if (m < 60) return `${m}m`;
  if (m < 60 * 48) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
}

function summarize(body) {
  let doc;
  try {
    doc = parser.parse(body);
  } catch {
    return { count: 0, newest: null };
  }
  const rows = [
    ...arr(doc.rss?.channel?.item).map((i) => str(i.pubDate) || str(i["dc:date"])),
    ...arr(doc.feed?.entry).map((e) => str(e.updated) || str(e.published)),
    ...arr(doc["rdf:RDF"]?.item).map((i) => str(i["dc:date"])),
  ];
  const times = rows.map((r) => Date.parse(r)).filter(Number.isFinite);
  return { count: rows.length, newest: times.length ? Math.max(...times) : null };
}

async function check(feed) {
  try {
    const res = await fetch(feed.url, {
      headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "follow",
    });
    const body = res.ok ? await res.text() : "";
    const { count, newest } = res.ok ? summarize(body) : { count: 0, newest: null };
    const stale = newest !== null && Date.now() - newest > MAX_AGE_DAYS * 86_400_000;
    return { id: feed.id, status: String(res.status), count, newest, stale, ok: res.ok && count > 0 && !stale };
  } catch (e) {
    const timeout = e?.name === "TimeoutError" || e?.name === "AbortError";
    return { id: feed.id, status: timeout ? "TIMEOUT" : "ERR", count: 0, newest: null, ok: false, detail: timeout ? "" : String(e?.cause?.code ?? e?.message ?? e) };
  }
}

const { feeds } = JSON.parse(await readFile(new URL("../data/feeds.json", import.meta.url), "utf8"));
const results = new Array(feeds.length);
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(CONCURRENCY, feeds.length) }, async () => {
    while (next < feeds.length) {
      const i = next++;
      results[i] = await check(feeds[i]);
    }
  }),
);

for (const r of results) {
  const a = r.newest === null ? "-" : age(r.newest);
  console.log(`${r.ok ? "ok  " : r.stale ? "STALE" : "DEAD"}  ${r.id.padEnd(24)} ${r.status.padEnd(8)} items=${String(r.count).padEnd(4)} newest=${a}${r.detail ? `  (${r.detail})` : ""}`);
}
const dead = results.filter((r) => !r.ok);
console.log(`\n${results.length - dead.length}/${results.length} feeds ok${dead.length ? `; failing (dead, empty or stale): ${dead.map((d) => d.id).join(", ")}` : ""}`);
process.exit(dead.length ? 1 : 0);
