import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "obscenity";
import { cached } from "../cache";
import type { Item } from "../types";

// Family-safe filter. Layers: (1) only news/search/event sources are ever fetched, (2) domain and
// publisher blocklist, (3) keyword + profanity matching, (4) optional remote moderation that fails
// CLOSED. The report button feeds layer 2 later. "Hide sensitive news" is a separate opt-in layer.

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

const ADULT =
  /\b(porn\w*|xxx|onlyfans|nsfw|nude\w*|naked|escort\s+(service|agency)s?|sex\s?tape|hentai|stripper\w*|strip\s?club\w*|brothel\w*|erotic\w*|fetish\w*|cam\s?girl\w*|adult\s+film)\b/i;

const SENSITIVE =
  /\b(murder\w*|homicide|shoot(?:ing|ings|er|ers|out)|stabb\w*|killed|killing|slain|dead|dies|died|fatal\w*|bod(?:y|ies)\s+found|massacre|kidnap\w*|rape\w*|sexual\s+assault|assault\w*|abus\w*|suicide|overdose|manslaughter|decapitat\w*)\b/i;

const BLOCKED = new Set(
  [
    "pornhub",
    "xvideos",
    "xnxx",
    "xhamster",
    "redtube",
    "youporn",
    "chaturbate",
    "onlyfans",
    "stripchat",
    "brazzers",
    ...(process.env.NEARSWELL_BLOCKED_DOMAINS ?? "").split(",").map((s) => s.trim().toLowerCase()),
  ].filter(Boolean),
);

function blockedSource(item: Item): boolean {
  const host = (() => {
    try {
      return new URL(item.url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  const name = item.source.toLowerCase();
  for (const b of BLOCKED) if (host.includes(b) || name.includes(b)) return true;
  return false;
}

// Always hidden, even with "show sensitive news": a trend list has no room for the context and
// support information that responsible coverage of these topics needs.
const ALWAYS_HIDE =
  /\b(suicid\w*|self[-\s]?harm\w*|child\s+(sexual\s+)?abuse|molest\w*|pedophil\w*|sex\s+traffick\w*|sexual\s+assault)\b/i;

export function isFamilySafe(text: string): boolean {
  return !matcher.hasMatch(text) && !ADULT.test(text) && !ALWAYS_HIDE.test(text);
}

export function isSensitive(text: string): boolean {
  return SENSITIVE.test(text);
}

/** Local layers only (no network). */
export function filterItems(items: Item[], opts: { hideSensitive: boolean }): Item[] {
  return items.filter((it) => {
    if (blockedSource(it)) return false;
    const texts = [it.title, ...(it.aliases ?? [])];
    for (const t of texts) {
      if (!isFamilySafe(t)) return false;
      if (opts.hideSensitive && isSensitive(t)) return false;
    }
    return true;
  });
}

/**
 * Optional layer 4: OpenAI moderation (free endpoint). Only public headlines are sent, never user
 * data. If a key is configured and the call fails, we DROP everything rather than risk showing
 * something unchecked.
 */
export async function moderateRemote(items: Item[]): Promise<Item[]> {
  const key = process.env.OPENAI_API_KEY;
  if (!key || items.length === 0) return items;
  try {
    const flagged = new Set<string>();
    const titles = [...new Set(items.map((i) => i.title))];
    for (let i = 0; i < titles.length; i += 30) {
      const chunk = titles.slice(i, i + 30);
      const results = await cached(`mod:${chunk.join("|")}`, 24 * 60 * 60_000, async () => {
        const res = await fetch("https://api.openai.com/v1/moderations", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify({ model: "omni-moderation-latest", input: chunk }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`moderation ${res.status}`);
        const data = (await res.json()) as {
          results: { flagged: boolean; categories: Record<string, boolean> }[];
        };
        return data.results;
      });
      results.forEach((r, k) => {
        if (r.flagged && (r.categories["sexual"] || r.categories["sexual/minors"])) flagged.add(chunk[k]);
      });
    }
    return items.filter((i) => !flagged.has(i.title));
  } catch {
    return [];
  }
}
