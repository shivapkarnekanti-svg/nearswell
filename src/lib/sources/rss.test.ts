import { describe, expect, it } from "vitest";
import { parseFeed } from "./rss";

const opts = { scope: "local" as const };

describe("parseFeed RSS", () => {
  it("reads an RSS item with link, date and the item's own <source>", () => {
    const body = `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>
      <item><title>Road closed</title><link>https://kxan.com/a</link><pubDate>Mon, 09 Nov 2026 18:00:00 GMT</pubDate><source url="https://kxan.com">KXAN</source></item>
    </channel></rss>`;
    const [item, ...rest] = parseFeed(body, opts);
    expect(rest).toHaveLength(0);
    expect(item).toMatchObject({ title: "Road closed", url: "https://kxan.com/a", source: "KXAN", kind: "news", scope: "local", weight: 1 });
    expect(item.publishedAt).toBe(Date.UTC(2026, 10, 9, 18));
  });

  it("prefers the publisher option, and falls back to guid and then to News", () => {
    const body = `<rss><channel><item><title>One</title><guid>https://x.com/g</guid></item></channel></rss>`;
    expect(parseFeed(body, opts)[0]).toMatchObject({ url: "https://x.com/g", source: "News", publishedAt: undefined });
    expect(parseFeed(body, { ...opts, source: "KUT", kind: "event", weight: 2, distanceKm: 7 })[0]).toMatchObject({
      source: "KUT",
      kind: "event",
      weight: 2,
      distanceKm: 7,
    });
  });

  it("strips the Google-style ' - Publisher' suffix", () => {
    const body = `<rss><channel>
      <item><title>Austin FC wins - KXAN</title><link>https://a.com/1</link><source>KXAN</source></item>
      <item><title>Other - Someone Else</title><link>https://a.com/2</link><source>KXAN</source></item>
    </channel></rss>`;
    const items = parseFeed(body, opts);
    expect(items[0].title).toBe("Austin FC wins");
    expect(items[1].title).toBe("Other - Someone Else");
  });

  it("strips HTML from titles", () => {
    const body = `<rss><channel><item><title><![CDATA[<b>Big</b> <a href="x">storm</a>   tonight]]></title><link>https://a.com/1</link></item></channel></rss>`;
    expect(parseFeed(body, opts)[0].title).toBe("Big storm tonight");
  });

  it("decodes numeric and named entities left in titles", () => {
    const body = `<rss><channel><item><title>Texas&#039; &#x27;big-game&#x27; &amp; &rsquo;hunter&rsquo; &bogus;</title><link>https://a.com/1</link></item></channel></rss>`;
    expect(parseFeed(body, opts)[0].title).toBe("Texas' 'big-game' & ’hunter’ &bogus;");
  });

  it("drops rows with a missing, empty or non-http(s) url", () => {
    const body = `<rss><channel>
      <item><title>Good</title><link>https://a.com/1</link></item>
      <item><title>Script</title><link>javascript:alert(1)</link></item>
      <item><title>Ftp</title><link>ftp://a.com/x</link></item>
      <item><title>No link</title></item>
      <item><title></title><link>https://a.com/empty</link></item>
    </channel></rss>`;
    expect(parseFeed(body, opts).map((i) => i.title)).toEqual(["Good"]);
  });
});

describe("parseFeed Atom", () => {
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>City Alerts</title>
    <entry>
      <title>Water main break</title>
      <link rel="self" href="https://city.gov/feed/1.xml"/>
      <link rel="alternate" href="https://city.gov/news/1"/>
      <published>2026-11-09T18:00:00Z</published>
    </entry>
    <entry>
      <title>No rel link</title>
      <link href="https://city.gov/news/2"/>
      <updated>2026-11-08T12:00:00Z</updated>
    </entry>
  </feed>`;

  it("uses the rel=alternate link, not rel=self, and the feed title as publisher", () => {
    const items = parseFeed(atom, opts);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ title: "Water main break", url: "https://city.gov/news/1", source: "City Alerts" });
    expect(items[0].publishedAt).toBe(Date.UTC(2026, 10, 9, 18));
  });

  it("accepts a link with no rel and falls back to <updated>", () => {
    const item = parseFeed(atom, opts)[1];
    expect(item.url).toBe("https://city.gov/news/2");
    expect(item.publishedAt).toBe(Date.UTC(2026, 10, 8, 12));
  });

  it("drops an entry whose only link is rel=self and not http", () => {
    const body = `<feed><title>T</title><entry><title>Only self</title><link rel="self" href="/relative"/></entry></feed>`;
    expect(parseFeed(body, opts)).toEqual([]);
  });
});

describe("parseFeed bad input", () => {
  it("returns [] for malformed or non-feed input", () => {
    expect(parseFeed("<rss><channel><item><title>Broken", opts)).toEqual([]);
    expect(parseFeed("not xml at all", opts)).toEqual([]);
    expect(parseFeed("", opts)).toEqual([]);
    expect(parseFeed("<html><body>hi</body></html>", opts)).toEqual([]);
  });
});
