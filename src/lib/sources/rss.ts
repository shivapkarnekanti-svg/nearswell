import { asArray, fetchText, text, xml } from "../http";
import type { Item, ItemKind, ItemScope } from "../types";

export interface FeedOptions {
  scope: ItemScope;
  /** Publisher name. Falls back to the item's own <source> element, then "News". */
  source?: string;
  kind?: ItemKind;
  weight?: number;
  distanceKm?: number;
}

type Node = Record<string, unknown>;

const clean = (s: string) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The page link of an Atom <entry>: prefer rel="alternate" (or no rel), skip rel="self" and the like. */
function atomLink(entry: Node): string {
  const links = asArray(entry.link as Node | Node[] | undefined);
  const pick = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate") ?? links[0];
  return pick ? String(pick["@_href"] ?? "") : "";
}

function toItem(rawTitle: string, url: string, when: string, sourceName: string, o: FeedOptions): Item | null {
  let title = clean(rawTitle);
  // Google News appends " - Publisher" to every headline.
  const suffix = ` - ${sourceName}`;
  if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  const published = Date.parse(when);
  return {
    title,
    url,
    source: sourceName,
    kind: o.kind ?? "news",
    scope: o.scope,
    publishedAt: Number.isFinite(published) ? published : undefined,
    weight: o.weight ?? 1,
    distanceKm: o.distanceKm,
  };
}

/** Parse an RSS 2.0 or Atom document into items. Returns [] for anything else. Never throws. */
export function parseFeed(body: string, o: FeedOptions): Item[] {
  let doc: { rss?: { channel?: { item?: unknown } }; feed?: { entry?: unknown; title?: unknown } };
  try {
    doc = xml.parse(body);
  } catch {
    return [];
  }
  const rows: Item[] = [];

  for (const it of asArray(doc.rss?.channel?.item as Node | Node[] | undefined)) {
    const name = o.source ?? (text(it.source) || "News");
    const item = toItem(text(it.title), text(it.link) || text(it.guid), text(it.pubDate) || text(it["dc:date"]), name, o);
    if (item) rows.push(item);
  }

  const atomEntries = asArray(doc.feed?.entry as Node | Node[] | undefined);
  for (const e of atomEntries) {
    const name = o.source ?? (text(doc.feed?.title) || "News");
    const item = toItem(text(e.title), atomLink(e), text(e.published) || text(e.updated), name, o);
    if (item) rows.push(item);
  }
  return rows;
}

/** Fetch and parse one feed. Throws when the feed cannot be fetched, so the caller can report it as failed. */
export async function readRssFeed(url: string, o: FeedOptions): Promise<Item[]> {
  const body = await fetchText(url);
  if (!body) throw new Error(`feed unavailable: ${url}`);
  return parseFeed(body, o);
}
