import type { Item } from "../types";

const STOP = new Set(
  (
    "a an the and or but of in on at to for from by with as is are was were be been it its this that these those " +
    "after before over under into out up down off about amid new says say said will would could should may might can has have had " +
    "not no more most than then also just their his her they them our your you we he she who whom what when where why how vs via " +
    "live update updates latest news report reports today tonight"
  ).split(" "),
);

/** Lowercase, strip accents and punctuation, drop filler words, fold simple plurals. */
export function tokens(s: string): Set<string> {
  const out = new Set<string>();
  for (const raw of s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)) {
    if (raw.length < 3 || STOP.has(raw)) continue;
    out.add(raw.length > 4 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw);
  }
  return out;
}

/** Publisher identity that treats "KXAN", "kxan.com" and "The Texas Tribune"/"texastribune.org" alike. */
export function pubKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/\.(com|org|net|edu|gov|co\.uk|co|tv|news|info|io)$/, "")
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]/g, "");
}

function overlap(a: Set<string>, b: Set<string>): { inter: number; union: number; min: number } {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return { inter, union: a.size + b.size - inter, min: Math.min(a.size, b.size) };
}

/** Do two headlines describe the same story? Jaccard overlap, or strong containment of 2+ shared words. */
export function sameStory(a: Set<string>, b: Set<string>): boolean {
  if (!a.size || !b.size) return false;
  const { inter, union, min } = overlap(a, b);
  return inter / union >= 0.5 || (inter >= 2 && inter / min >= 0.8);
}

/** Is every word of a short search keyword present in a headline? */
function keywordIn(keyword: Set<string>, title: Set<string>): boolean {
  if (!keyword.size) return false;
  for (const t of keyword) if (!title.has(t)) return false;
  if (keyword.size >= 2) return true;
  const [only] = keyword;
  return only.length >= 6; // single short words ("game", "storm") are too ambiguous
}

export function canonicalUrl(u: string): string {
  try {
    const url = new URL(u);
    if (url.hostname === "news.google.com") return u; // opaque redirect ids: keep as-is
    for (const k of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref|cmpid|mc_)/i.test(k)) url.searchParams.delete(k);
    }
    url.hash = "";
    return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/$/, "")}${url.search}`;
  } catch {
    return u;
  }
}

/** Group items about the same story. Returns clusters as arrays of items. */
export function clusterItems(items: Item[]): Item[][] {
  const n = items.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const main = items.map((i) => tokens(i.title));
  const aliases = items.map((i) => (i.aliases ?? []).map(tokens));
  const urls = items.map((i) => canonicalUrl(i.url));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (find(i) === find(j)) continue;
      if (urls[i] === urls[j]) {
        union(i, j);
        continue;
      }
      const a = items[i];
      const b = items[j];
      let same = false;
      if (a.kind === "search" && b.kind === "search") {
        same = sameStory(main[i], main[j]);
      } else if (a.kind === "search" || b.kind === "search") {
        const [s, o] = a.kind === "search" ? [i, j] : [j, i];
        same = keywordIn(main[s], main[o]) || aliases[s].some((al) => sameStory(al, main[o]));
      } else {
        same = sameStory(main[i], main[j]);
      }
      if (same) union(i, j);
    }
  }

  const groups = new Map<number, Item[]>();
  items.forEach((it, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(it);
    else groups.set(r, [it]);
  });
  return [...groups.values()];
}

export function titleCase(s: string): string {
  return s.replace(/\b([a-z])([a-z']*)/g, (_, a: string, b: string) => a.toUpperCase() + b);
}
