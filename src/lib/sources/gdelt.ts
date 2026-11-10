import { fetchText } from "../http";
import { cached, MINUTE } from "../cache";
import type { Item, ItemScope } from "../types";

// GDELT is free and open, but asks clients to send at most one request every 5 seconds.
// All calls go through one queue that enforces that gap.
let tail: Promise<unknown> = Promise.resolve();
let lastAt = 0;
const GAP_MS = 5200;

function throttled<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(async () => {
    const wait = lastAt + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      return await job();
    } finally {
      lastAt = Date.now();
    }
  });
  tail = run.catch(() => undefined);
  return run;
}

// After a failure (a 429 rate limit shows up as a non-OK or non-JSON reply) stop calling GDELT for a
// while: every extra request during a cooldown only extends the block.
const COOLDOWN_MS = 3 * 60_000;
let coolUntil = 0;

/** Test helper. */
export function _resetGdelt(): void {
  coolUntil = 0;
  lastAt = 0;
}

function parseSeen(s: string): number | undefined {
  // "20261110T010000Z"
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : undefined;
}

interface GdeltArticle {
  url: string;
  title: string;
  seendate: string;
  domain: string;
  language?: string;
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** True when `term` appears in `title` as a whole word or phrase (case and accent insensitive). */
export function titleMentions(title: string, term: string): boolean {
  const t = fold(term).trim();
  if (!t) return true;
  const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(fold(title));
}

/**
 * Recent English-language articles that mention a place. GDELT matches the query anywhere in the
 * article text, so national stories that mention the place in passing come back too. When
 * `mustMention` is set, only articles whose headline names it are kept.
 */
export async function gdeltArticles(query: string, scope: ItemScope, limit = 25, mustMention?: string): Promise<Item[]> {
  const items = await gdeltRaw(query, scope, limit);
  return mustMention ? items.filter((i) => titleMentions(i.title, mustMention)) : items;
}

function gdeltRaw(query: string, scope: ItemScope, limit: number): Promise<Item[]> {
  return cached(`gdelt:${query}`, 30 * MINUTE, () => {
    // Fail fast during a cooldown instead of waiting in the 5 s queue first.
    if (Date.now() < coolUntil) return Promise.reject(new Error("gdelt cooling down after a failure"));
    return throttled(async () => {
      if (Date.now() < coolUntil) throw new Error("gdelt cooling down after a failure");
      const q = encodeURIComponent(`${query} sourcelang:english`);
      const body = await fetchText(
        `https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=artlist&format=json&maxrecords=${limit}&timespan=1d&sort=datedesc`,
        20_000,
      );
      if (!body) {
        coolUntil = Date.now() + COOLDOWN_MS;
        throw new Error("gdelt unavailable");
      }
      let data: { articles?: GdeltArticle[] };
      try {
        data = JSON.parse(body);
      } catch {
        coolUntil = Date.now() + COOLDOWN_MS;
        throw new Error("gdelt rate-limited or returned non-JSON");
      }
      return (data.articles ?? [])
        .filter((a) => a.title && a.url)
        .map(
          (a): Item => ({
            title: a.title.trim(),
            url: a.url,
            source: a.domain.replace(/^www\./, ""),
            kind: "news",
            scope,
            publishedAt: parseSeen(a.seendate),
            weight: 0.8,
          }),
        );
    });
  });
}
