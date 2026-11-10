import { afterEach, describe, expect, it, vi } from "vitest";
import { nwsAlerts, nwsStateAlerts, parseNwsAlerts } from "./nwsAlerts";

afterEach(() => vi.unstubAllGlobals());

const alert = (event: string, severity: string, areaDesc = "Travis, TX", sent = "2026-11-09T18:00:00Z") => ({
  properties: { event, severity, areaDesc, sent },
});

describe("parseNwsAlerts", () => {
  it("keeps Moderate and above, drops Minor and Unknown", () => {
    const items = parseNwsAlerts(
      {
        features: [
          alert("Wind Advisory", "Minor"),
          alert("Dense Fog", "Unknown"),
          alert("Flood Watch", "Moderate"),
          alert("Tornado Warning", "Severe", "Hays, TX"),
          alert("Excessive Heat", "Extreme", "Bastrop, TX"),
        ],
      },
      30.27,
      -97.74,
    );
    expect(items.map((i) => [i.title, i.weight])).toEqual([
      ["Flood Watch for Travis, TX", 1.5],
      ["Tornado Warning for Hays, TX", 2.5],
      ["Excessive Heat for Bastrop, TX", 3],
    ]);
    expect(items[0]).toMatchObject({
      source: "National Weather Service",
      kind: "event",
      scope: "local",
      url: "https://forecast.weather.gov/MapClick.php?lat=30.27&lon=-97.74",
    });
    expect(items[0].publishedAt).toBe(Date.UTC(2026, 10, 9, 18));
  });

  it("drops duplicate titles", () => {
    const items = parseNwsAlerts(
      { features: [alert("Flood Watch", "Moderate"), alert("Flood Watch", "Severe"), alert("Flood Watch", "Moderate", "Hays, TX")] },
      1,
      2,
    );
    expect(items.map((i) => i.title)).toEqual(["Flood Watch for Travis, TX", "Flood Watch for Hays, TX"]);
  });

  it("summarizes long area lists and handles a missing area", () => {
    const [many, none] = parseNwsAlerts({ features: [alert("Storm", "Severe", "A; B; C; D"), alert("Fire Weather", "Severe", "")] }, 1, 2);
    expect(many.title).toBe("Storm for A, B +2 more");
    expect(none.title).toBe("Fire Weather");
  });

  it("falls back to effective time and tolerates a missing one", () => {
    const [a, b] = parseNwsAlerts(
      {
        features: [
          { properties: { event: "A", severity: "Severe", effective: "2026-11-09T10:00:00Z" } },
          { properties: { event: "B", severity: "Severe" } },
        ],
      },
      1,
      2,
    );
    expect(a.publishedAt).toBe(Date.UTC(2026, 10, 9, 10));
    expect(b.publishedAt).toBeUndefined();
  });

  it("survives malformed input", () => {
    expect(parseNwsAlerts(null, 1, 2)).toEqual([]);
    expect(parseNwsAlerts({ features: "nope" }, 1, 2)).toEqual([]);
    expect(parseNwsAlerts({ features: [null, 5, {}, { properties: { severity: "Severe" } }] }, 1, 2)).toEqual([]);
  });
});

describe("nwsAlerts", () => {
  it("returns [] without a request outside the US", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await nwsAlerts(52.52, 13.405, "DE")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("queries the point rounded to 4 decimals", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ features: [alert("Flood Watch", "Moderate")] })));
    vi.stubGlobal("fetch", f);
    const items = await nwsAlerts(30.123456, -97.654321, "US");
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe("https://api.weather.gov/alerts/active?point=30.1235,-97.6543");
    expect(items).toHaveLength(1);
  });

  it("throws when the API fails or returns non-JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    await expect(nwsAlerts(41.1111, -87.1111, "US")).rejects.toThrow("nws unavailable");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>")));
    await expect(nwsAlerts(42.2222, -88.2222, "US")).rejects.toThrow("non-JSON");
  });
});

describe("parseNwsAlerts office links", () => {
  const withWeb = (web?: string) => ({ properties: { event: "Flood Warning", severity: "Severe", areaDesc: "Tom Green, TX", sent: "2026-11-09T18:00:00Z", web } });

  it("links to the forecast by default and to the office page with officeLinks", () => {
    const json = { features: [withWeb("http://www.weather.gov/sjt")] };
    expect(parseNwsAlerts(json, 31, -100)[0].url).toBe("https://forecast.weather.gov/MapClick.php?lat=31&lon=-100");
    expect(parseNwsAlerts(json, 31, -100, { officeLinks: true })[0].url).toBe("https://www.weather.gov/sjt");
  });

  it("falls back to the NWS alerts map when web is missing, foreign, a bare homepage or not a URL", () => {
    for (const web of [undefined, "https://evil.example/x", "not a url", "javascript:alert(1)", "https://www.weather.gov/", "http://weather.gov"]) {
      expect(parseNwsAlerts({ features: [withWeb(web)] }, 31, -100, { officeLinks: true })[0].url).toBe("https://www.weather.gov/alerts");
    }
  });

  it("uses the scope option", () => {
    expect(parseNwsAlerts({ features: [withWeb()] }, 31, -100, { scope: "state" })[0].scope).toBe("state");
  });
});

describe("nwsStateAlerts", () => {
  it("returns [] without a request outside the US or without a state code", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await nwsStateAlerts(50, 10, "BY", "DE")).toEqual([]);
    expect(await nwsStateAlerts(30, -97, "", "US")).toEqual([]);
    expect(await nwsStateAlerts(30, -97, "Texas", "US")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("queries the state area, ranks by severity and applies the limit", async () => {
    const body = JSON.stringify({
      features: [alert("Flood Watch", "Moderate", "A, OK"), alert("Tornado Warning", "Extreme", "B, OK"), alert("Wind Warning", "Severe", "C, OK")],
    });
    const f = vi.fn(async () => new Response(body));
    vi.stubGlobal("fetch", f);
    const items = await nwsStateAlerts(35.5, -97.5, "OK", "US", 2);
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain("alerts/active?area=OK");
    expect(items.map((i) => i.title)).toEqual(["Tornado Warning for B, OK", "Wind Warning for C, OK"]);
    expect(items.every((i) => i.scope === "state")).toBe(true);
  });

  it("throws when the API fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    await expect(nwsStateAlerts(38.5, -98, "KS", "US")).rejects.toThrow();
  });
});
