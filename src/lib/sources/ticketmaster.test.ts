import { afterEach, describe, expect, it, vi } from "vitest";
import { geohash, parseTicketmaster, ticketmasterEnabled, ticketmasterEvents } from "./ticketmaster";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("geohash", () => {
  it("matches the reference value", () => {
    expect(geohash(57.64911, 10.40744, 11)).toBe("u4pruydqqvj");
  });

  it("defaults to 7 characters", () => {
    expect(geohash(57.64911, 10.40744)).toBe("u4pruyd");
  });
});

describe("parseTicketmaster", () => {
  const venue = { name: "Moody Center", location: { latitude: "30.2849", longitude: "-97.7341" } };

  it("names the venue and computes distance when a venue is present", () => {
    const [item] = parseTicketmaster(
      { _embedded: { events: [{ name: "Taylor Swift", url: "https://ticketmaster.com/e/1", _embedded: { venues: [venue] } }] } },
      30.2672,
      -97.7431,
    );
    expect(item).toMatchObject({ title: "Taylor Swift at Moody Center", source: "Ticketmaster", kind: "event", scope: "local", weight: 1 });
    expect(item.publishedAt).toBeUndefined();
    expect(item.distanceKm).toBeGreaterThanOrEqual(1);
    expect(item.distanceKm).toBeLessThanOrEqual(3);
  });

  it("does not repeat the venue when the event name already has it", () => {
    const [item] = parseTicketmaster(
      { _embedded: { events: [{ name: "Show at Moody Center", url: "https://t.com/1", _embedded: { venues: [venue] } }] } },
      30.2672,
      -97.7431,
    );
    expect(item.title).toBe("Show at Moody Center");
  });

  it("works without a venue: plain name, no distance", () => {
    const [item] = parseTicketmaster({ _embedded: { events: [{ name: "Mystery Gig", url: "https://t.com/2" }] } }, 30, -97);
    expect(item.title).toBe("Mystery Gig");
    expect(item.distanceKm).toBeUndefined();
  });

  it("omits distance when the venue has no usable coordinates", () => {
    const [item] = parseTicketmaster(
      { _embedded: { events: [{ name: "Gig", url: "https://t.com/3", _embedded: { venues: [{ name: "Hall" }] } }] } },
      30,
      -97,
    );
    expect(item).toMatchObject({ title: "Gig at Hall", distanceKm: undefined });
  });

  it("drops duplicates (case-insensitive), bad urls and nameless rows", () => {
    const items = parseTicketmaster(
      {
        _embedded: {
          events: [
            { name: "Show", url: "https://t.com/a" },
            { name: "SHOW", url: "https://t.com/b" },
            { name: "Bad", url: "javascript:alert(1)" },
            { name: "", url: "https://t.com/c" },
          ],
        },
      },
      1,
      2,
    );
    expect(items.map((i) => i.title)).toEqual(["Show"]);
  });

  it("survives malformed responses", () => {
    expect(parseTicketmaster(null, 1, 2)).toEqual([]);
    expect(parseTicketmaster({ _embedded: { events: "x" } }, 1, 2)).toEqual([]);
    expect(parseTicketmaster({}, 1, 2)).toEqual([]);
  });
});

describe("ticketmasterEvents", () => {
  it("is disabled without a key, including a blank one", () => {
    vi.stubEnv("TICKETMASTER_API_KEY", "");
    expect(ticketmasterEnabled()).toBe(false);
    vi.stubEnv("TICKETMASTER_API_KEY", "   ");
    expect(ticketmasterEnabled()).toBe(false);
    vi.stubEnv("TICKETMASTER_API_KEY", "k");
    expect(ticketmasterEnabled()).toBe(true);
  });

  it("makes no request and returns [] without a key", async () => {
    vi.stubEnv("TICKETMASTER_API_KEY", "");
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await ticketmasterEvents(30.27, -97.74, 25)).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("sends a geohash, clamped radius and key when enabled", async () => {
    vi.stubEnv("TICKETMASTER_API_KEY", "secret");
    const f = vi.fn(async () => new Response(JSON.stringify({ _embedded: { events: [{ name: "Gig", url: "https://t.com/1" }] } })));
    vi.stubGlobal("fetch", f);
    const items = await ticketmasterEvents(12.345, 45.678, 500, 5);
    const url = new URL(String((f.mock.calls[0] as unknown[])[0]));
    expect(url.searchParams.get("apikey")).toBe("secret");
    expect(url.searchParams.get("geoPoint")).toBe(geohash(12.35, 45.68));
    expect(url.searchParams.get("radius")).toBe("100");
    expect(url.searchParams.get("size")).toBe("5");
    expect(items).toHaveLength(1);
  });
});
