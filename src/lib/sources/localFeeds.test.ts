import { afterEach, describe, expect, it, vi } from "vitest";
import type { Place } from "../types";
import { localFeeds, selectFeeds, usableFeeds, type Feed } from "./localFeeds";

afterEach(() => vi.unstubAllGlobals());

const feed = (over: Partial<Feed> & { id: string }): Feed => ({
  name: over.id,
  url: `https://example.com/${over.id}.xml`,
  kind: "news",
  level: "city",
  admin1Code: "TX",
  countryCode: "US",
  termsStatus: "unverified",
  ...over,
});

const AUSTIN = { lat: 30.2672, lon: -97.7431 };
const DALLAS = { lat: 32.7767, lon: -96.797 };

const registry: Feed[] = [
  feed({ id: "austin-a", city: "Austin", ...AUSTIN }),
  feed({ id: "round-rock", city: "Round Rock", lat: 30.5083, lon: -97.6789 }), // about 27 km from Austin
  feed({ id: "dallas-a", city: "Dallas", ...DALLAS }),
  feed({ id: "tx-state", level: "state" }),
  feed({ id: "ok-state", level: "state", admin1Code: "OK" }),
  feed({ id: "mx-state", level: "state", countryCode: "MX" }),
];

const austin: Place = { name: "Austin", admin1: "Texas", admin1Code: "TX", countryCode: "US", country: "United States", ...AUSTIN, pop: 960000 };
const ids = (r: { feed: Feed }[]) => r.map((x) => x.feed.id).sort();

describe("selectFeeds", () => {
  it("picks Austin feeds and not Dallas, with distance", () => {
    const picked = selectFeeds(registry, austin, "city", 25);
    expect(ids(picked)).toEqual(["austin-a", "round-rock"]);
    expect(picked.find((x) => x.feed.id === "austin-a")?.distanceKm).toBe(0);
    expect(picked.find((x) => x.feed.id === "round-rock")?.distanceKm).toBeGreaterThan(20);
  });

  it("still uses the 30 km metro reach when the nearby radius is 5 km", () => {
    expect(ids(selectFeeds(registry, austin, "nearby", 5))).toEqual(["austin-a", "round-rock"]);
  });

  it("widens past the metro reach when the radius is larger", () => {
    expect(ids(selectFeeds(registry, austin, "nearby", 100))).toEqual(["austin-a", "round-rock"]);
    expect(ids(selectFeeds(registry, austin, "nearby", 400))).toContain("dallas-a");
  });

  it("state scope returns only same-state, state-level feeds", () => {
    const picked = selectFeeds(registry, austin, "state", 25);
    expect(ids(picked)).toEqual(["tx-state"]);
    expect(picked[0].distanceKm).toBeUndefined();
  });

  it("country scope returns nothing", () => {
    expect(selectFeeds(registry, austin, "country", 25)).toEqual([]);
  });

  it("returns nothing for a place no feed covers", () => {
    const nowhere = { lat: 64.8378, lon: -147.7164, admin1Code: "AK", countryCode: "US" };
    expect(selectFeeds(registry, nowhere, "city", 25)).toEqual([]);
    expect(selectFeeds(registry, nowhere, "nearby", 25)).toEqual([]);
  });

  it("skips city feeds without coordinates", () => {
    expect(selectFeeds([feed({ id: "nocoords" })], austin, "city", 25)).toEqual([]);
  });
});

describe("usableFeeds", () => {
  const mixed = [feed({ id: "u1" }), feed({ id: "c1", termsStatus: "checked" })];

  it("production keeps only checked feeds", () => {
    expect(usableFeeds(mixed, { NODE_ENV: "production" }).map((f) => f.id)).toEqual(["c1"]);
  });

  it("development and test keep every feed", () => {
    expect(usableFeeds(mixed, { NODE_ENV: "development" })).toHaveLength(2);
    expect(usableFeeds(mixed, { NODE_ENV: "test" })).toHaveLength(2);
    expect(usableFeeds(mixed, {})).toHaveLength(2);
  });

  it("ALLOW_UNVERIFIED_FEEDS overrides in both directions", () => {
    expect(usableFeeds(mixed, { NODE_ENV: "production", ALLOW_UNVERIFIED_FEEDS: "true" })).toHaveLength(2);
    expect(usableFeeds(mixed, { NODE_ENV: "development", ALLOW_UNVERIFIED_FEEDS: "false" }).map((f) => f.id)).toEqual(["c1"]);
  });
});

const rss = (title: string) =>
  `<rss><channel><item><title>${title}</title><link>https://example.com/${encodeURIComponent(title)}</link></item></channel></rss>`;

describe("localFeeds", () => {
  it("makes no request and returns [] when no feed covers the place", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await localFeeds(austin, "country", 25, registry)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("tags source, scope, weight and distance on the items", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(rss("Hello"))));
    const items = await localFeeds(austin, "city", 25, [feed({ id: "tag-test", name: "KXAN", kind: "gov", city: "Austin", ...AUSTIN })]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Hello", source: "KXAN", scope: "local", weight: 1.2, distanceKm: 0 });
  });

  it("marks state-level feeds as state scope", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(rss("Statewide"))));
    const items = await localFeeds(austin, "state", 25, [feed({ id: "state-scope-test", level: "state" })]);
    expect(items[0]).toMatchObject({ scope: "state", distanceKm: undefined });
  });

  it("keeps the working feeds when one feed fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (String(url).includes("bad-one") ? new Response("nope", { status: 500 }) : new Response(rss("Survivor")))),
    );
    const items = await localFeeds(austin, "city", 25, [
      feed({ id: "bad-one", city: "Austin", ...AUSTIN }),
      feed({ id: "good-one", city: "Austin", ...AUSTIN }),
    ]);
    expect(items.map((i) => i.title)).toEqual(["Survivor"]);
  });

  it("throws when every feed fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    await expect(
      localFeeds(austin, "city", 25, [feed({ id: "all-fail-1", city: "Austin", ...AUSTIN }), feed({ id: "all-fail-2", city: "Austin", ...AUSTIN })]),
    ).rejects.toThrow("all local feeds unavailable");
  });

  it("returns [] without throwing when feeds load but are empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<rss><channel></channel></rss>")));
    expect(await localFeeds(austin, "city", 25, [feed({ id: "empty-feed", city: "Austin", ...AUSTIN })])).toEqual([]);
  });

  it("drops items older than 7 days but keeps undated ones", async () => {
    const day = 24 * 3_600_000;
    const stamp = (ms: number) => new Date(Date.now() - ms).toUTCString();
    const body = `<rss><channel>
      <item><title>Fresh</title><link>https://example.com/fresh</link><pubDate>${stamp(2 * 3_600_000)}</pubDate></item>
      <item><title>Old</title><link>https://example.com/old</link><pubDate>${stamp(30 * day)}</pubDate></item>
      <item><title>Undated</title><link>https://example.com/undated</link></item>
    </channel></rss>`;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
    const items = await localFeeds(austin, "city", 25, [feed({ id: "age-test", city: "Austin", ...AUSTIN })]);
    expect(items.map((i) => i.title).sort()).toEqual(["Fresh", "Undated"]);
  });

  it("caps each feed at 15 items", async () => {
    const many = `<rss><channel>${Array.from({ length: 20 }, (_, i) => `<item><title>T${i}</title><link>https://example.com/${i}</link></item>`).join("")}</channel></rss>`;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(many)));
    const items = await localFeeds(austin, "city", 25, [feed({ id: "cap-test", city: "Austin", ...AUSTIN })]);
    expect(items).toHaveLength(15);
  });
});
