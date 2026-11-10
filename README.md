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
| Nearby (radius) | News (licensed API, or Google News geo feeds in dev) for the biggest towns inside the radius, GDELT, a few state search trends only if local news backs them. Thin data auto-widens to 60 km and says so. |
| City | Google News geo feed, GDELT |
| State | Google Trends (US states, verified), Google News search, GDELT |
| Country | Google Trends, Google News top stories |

- **Dedupe:** canonical URLs, publisher identity, and headline token overlap (Jaccard / containment). Light rewrites merge; heavy paraphrases do not (that needs embeddings).
- **Family-safe:** domain blocklist, adult and profanity matching (`obscenity`), always-blocked self-harm topics, optional "hide sensitive news", optional OpenAI moderation that fails closed.
- **Privacy:** the position is rounded to ~5 km before it is sent; the server never stores it; place lookup is offline.

## Before a public launch

1. **News licensing.** Google News RSS is for personal, non-commercial use. Set `NEWS_API_PROVIDER` (`gnews` or `newsdata`) and `NEWS_API_KEY` and it switches off automatically; the adapter is `src/lib/sources/licensedNews.ts`. Confirm the vendor's commercial terms and plan (free tiers are usually dev-only), and check the first real response, since the parsers were tested on sample data only. News APIs search by place name, so Nearby results are keyword matches on town names, not geotagged. Paid plans meter requests: results cache 30 minutes and Nearby queries only the three biggest towns. Google Trends RSS is informal too.
2. GDELT allows one request per 5 seconds; this app queues and caches, but it is best-effort.
3. The cache is in memory per process. Use Redis/Upstash when running several instances.
4. Add rate limiting on `/api/*` and bot protection if abuse appears.
5. "Report this trend" currently hides the trend for that user only; it does not reach a server-side blocklist yet.
6. Confirm the name (trademarks, domain), the Figtree license text, and add GeoNames attribution (already on the privacy page).
7. Events (Ticketmaster) and the daily digest are not built.
