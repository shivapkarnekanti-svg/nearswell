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

/** Recent English-language articles that mention a place. */
export function gdeltArticles(query: string, scope: ItemScope, limit = 25): Promise<Item[]> {
  return cached(`gdelt:${query}`, 30 * MINUTE, () =>
    throttled(async () => {
      const q = encodeURIComponent(`${query} sourcelang:english`);
      const body = await fetchText(
        `https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=artlist&format=json&maxrecords=${limit}&timespan=1d&sort=datedesc`,
        20_000,
      );
      if (!body) throw new Error("gdelt unavailable");
      let data: { articles?: GdeltArticle[] };
      try {
        data = JSON.parse(body);
      } catch {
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
    }),
  );
}
