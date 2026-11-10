# Nearswell

What's rising near you: the top 10 local trends for a radius, city, state, or country. Next.js 16 web app (installable PWA), no database.

## Run it

```bash
npm install
cp .env.example .env.local   # optional
npm run dev                  # http://localhost:3000
npm test                     # unit tests (dedupe, ranking, family-safe filter)
npm run build && npm start   # production
```

`data/places.json` (70k towns) is built from the free GeoNames dump. To rebuild it, download
`cities5000.zip` and `admin1CodesASCII.txt` from download.geonames.org/export/dump into `data/`, unzip, then `npm run data`.

## How it works

`src/lib/trends.ts` runs: **sources → family-safe filter → cluster (dedupe) → rank → top 10**, cached per ~5 km cell for 15 minutes.

| Scope | Sources |
|---|---|
| Nearby (radius) | Curated local-outlet RSS feeds (`data/feeds.json`), GDELT, NWS weather alerts (US), Ticketmaster events (needs a key), News (licensed API, or Google News geo feeds in dev) for the biggest towns inside the radius, a few state search trends only if local news backs them. Thin data auto-widens to 60 km and says so. |
| City | Local feeds, GDELT, NWS alerts, Ticketmaster events, Google News geo feed (dev only) |
| State | Google Trends (US states, verified), NWS weather alerts for the whole state (US, Moderate and up, linked to the issuing NWS office page), state-level local feeds of the same state, Google News search, GDELT |
| Country | Google Trends, Google News top stories |

Free launch news stack (no paid news API): **local feeds** (headline, link and publisher name only; `data/feeds.json`, check them with `npm run feeds:check`), **GDELT**, **NWS alerts** (`api.weather.gov`, no key, Moderate severity and up) and **Ticketmaster** (free key, `TICKETMASTER_API_KEY`). Local feeds match a place within a 30 km metro reach (or the radius if larger). Ticketmaster uses the `geoPoint` geohash filter.

- **Dedupe:** canonical URLs, publisher identity, and headline token overlap (Jaccard / containment). Light rewrites merge; heavy paraphrases do not (that needs embeddings).
- **Family-safe:** domain blocklist, adult and profanity matching (`obscenity`), always-blocked self-harm topics, optional "hide sensitive news", optional OpenAI moderation that fails closed.
- **Privacy:** the position is rounded to ~5 km before it is sent; the server never stores it; place lookup is offline.

## Before a public launch

1. **News licensing.** Google News RSS is for personal, non-commercial use. Set `NEWS_API_PROVIDER` (`gnews` or `newsdata`) and `NEWS_API_KEY` and it switches off automatically; the adapter is `src/lib/sources/licensedNews.ts`. Confirm the vendor's commercial terms and plan (free tiers are usually dev-only), and check the first real response, since the parsers were tested on sample data only. News APIs search by place name, so Nearby results are keyword matches on town names, not geotagged. Paid plans meter requests: results cache 30 minutes and Nearby queries only the three biggest towns. Google Trends RSS is informal too.
1a. **Free stack for launch.** Set `ENABLE_GOOGLE_NEWS=false` in production (Google News RSS, GNews free and NewsData free all forbid public or commercial use).
   - **Feed terms:** every feed in `data/feeds.json` has a `termsStatus`. **In production only `checked` feeds run** (`ALLOW_UNVERIFIED_FEEDS` overrides: `true` forces unverified feeds on, `false` forces them off; unset means unverified feeds run in development only). On 2026-11-09 no feed is `checked`, so production has no local-feed news until a publisher permits use or an open-license feed is added. All 10 (KXAN, KVUE, KUT, WFAA, NBC 5, FOX 4, CBS Texas, D Magazine, Dallas Observer, Texas Tribune) are `unverified` (personal or non-commercial terms, or no terms found). Austin Monitor was removed because its feed is frozen since Nov 2025. Items older than 7 days are ignored, and `npm run feeds:check` flags dead, empty or stale (30+ days) feeds. The app shows only headline, link and publisher name.
   - **Ticketmaster:** the terms forbid deriving revenue from the API and caching Event Content beyond a reasonable period. Default quota is 5,000 calls a day, 5 per second. Re-read the terms before adding ads. The `YYYY-MM-DDTHH:mm:ssZ` date format and the `geoPoint` filter were checked against the live API on 2026-11-09 (HTTP 200, Austin venues returned).
   - **GDELT:** commercial use is allowed at no fee; credit the GDELT Project and link to https://www.gdeltproject.org/ (per gdeltproject.org/about.html, read 2026-11-09). The credit and link are on the privacy page ("Where trends come from"); also add it wherever GDELT headlines are listed if the UI ever shows per-source badges.
   - **NWS:** US government data, no key; send a descriptive User-Agent.
2. GDELT allows one request per 5 seconds; this app queues and caches, but it is best-effort.
3. The cache is in memory per process. Use Redis/Upstash when running several instances.
4. Add bot protection if abuse appears. Rate limiting on `/api/trends`, `/api/places` and `/api/card` is built in (`src/lib/ratelimit.ts`), but it is in memory per process: use a shared store like Redis/Upstash when running several instances. The client IP comes from `x-forwarded-for` (Next.js 16 has no `request.ip`), which is only trustworthy behind a proxy that sets it.
5. "Report this trend" currently hides the trend for that user only; it does not reach a server-side blocklist yet.
6. Confirm the name (trademarks, domain), the Figtree license text, and add GeoNames attribution (already on the privacy page).
7. The daily digest is not built.

## Deploying (Vercel)

1. Import the GitHub repo at vercel.com/new (framework: Next.js, defaults are fine).
2. Environment variables (Project Settings, Environment Variables, Production):
   - `ENABLE_GOOGLE_NEWS` = `false`
   - `TICKETMASTER_API_KEY` = your Consumer Key (optional; events are off without it)
   - `NEXT_PUBLIC_SITE_URL` = the production URL, for example `https://nearswell.vercel.app` (read at build time: set it, then redeploy)
   - Leave `ALLOW_UNVERIFIED_FEEDS` unset so only feeds with checked terms run in production.
3. `next.config.ts` ships `data/places.json` and `data/feeds.json` with every server route (`outputFileTracingIncludes`); confirm `/api/places?q=Austin` returns results after the first deploy.
4. The cache and the rate limiter live in each serverless instance's memory, so limits and cache hits are per instance. Use Redis or Upstash if that matters.
5. Vercel's Hobby plan is for non-commercial use only; move to Pro before adding ads or charging.
