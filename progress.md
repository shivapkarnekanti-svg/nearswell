# Nearswell progress

## Done
- Baseline commit 302ebe4 (code as found; project root is `D:\dev\Nearswell\nearswell`, nested).
- `npm ci` OK (398 packages). `scripts/memwatch.ps1` written; runs hidden, logs to `.mem.log`.
- WP-A: 42 unit tests (rss, localFeeds, nwsAlerts, ticketmaster). Sources suite: 5 files / 50 tests pass. Fixed `prefer-const` lint in `ticketmaster.ts` geohash.
- WP-C: feed terms research recorded in `data/feeds.json`.

- WP-B: `scripts/check-feeds.mjs`, `npm run feeds:check`, `src/lib/live.smoke.test.ts` (RUN_LIVE, 2 calls).
- Docs: README and `.env.example` updated.
- Bug found in e2e and fixed: raw `&#039;` in feed titles; `rss.ts` now decodes entities (+1 test).

- GDELT off-topic fix: `gdeltArticles(..., mustMention)` keeps only headlines that name the place (`titleMentions`: whole word, accent-insensitive), wired for state, city and nearby; +5 tests. Live Austin city probe: the Florida jet crash, UConn and Texas-Grambling stories are gone; 10 trends from local-feeds + gdelt. Tradeoff: GDELT stories that name only a suburb or neighborhood in the headline are dropped.

- Staleness: `feeds:check` flags STALE feeds (newest item over 30 days, `--max-age-days=N`) and exits 1; `localFeeds` drops items older than 7 days (undated kept); frozen `austin-monitor` row removed from `data/feeds.json` (10 feeds left). +1 test.
- GDELT credit and link added to the privacy page ("Where trends come from"); the source list there now matches the production stack (no Google News). README updated.

- Rate limiting: in-memory fixed window per route+client on `/api/trends` (30/min), `/api/places` (60/min), `/api/card` (20/min); 429 `{error:"rate_limited"}` + `Retry-After`. Client IP from x-forwarded-for / x-real-ip (Next 15+ removed `request.ip`); callers without those headers share one bucket with a 10x allowance. +8 tests.
- Phone-width browser check (375x812, built-in browser, DOM-based; screenshots timed out): landing, search, Austin results and privacy page render with no horizontal overflow; GDELT link present on privacy page.

- Production gate: `usableFeeds()` in `localFeeds.ts` keeps only `termsStatus: "checked"` feeds when NODE_ENV=production; unverified feeds run in development; `ALLOW_UNVERIFIED_FEEDS=true|false` overrides. +3 tests. Documented in README and `.env.example`.
- Open-license feed research (agent): 1 candidate found, none kept. NWS Texas alerts Atom feed (public domain per weather.gov/disclaimer) works, but its item links go to raw `api.weather.gov` JSON, not a readable page, so it was not added. Rejected: gov.texas.gov (no commercial use), Dallas City News (all rights reserved), Texas Observer (terms page 403), Texas Standard, Dallas PD blog, UT News, AgriLife, Houston Public Media (no reuse terms found), TxDOT, DPS, TDEM, Comptroller, Travis County, Dallas County (no working feed URL).

- State-scope NWS alerts: `nwsStateAlerts()` queries `api.weather.gov/alerts/active?area=<state>` (US only, 2-letter state code, Moderate+ severity, ranked by severity, max 15, 5 min cache), scope "state". Each alert links to its issuing office page (`properties.web`, weather.gov hosts only) or to the NWS alerts map when that is missing or a bare homepage. Wired into the state branch of `gather()` as `weather-alerts`. +6 tests. Live Texas probe: `weather-alerts` in sourcesUsed and "Flood Warning for Mason, TX" in the top 10.

- Ticketmaster verified live: the key was saved as `.env.local.txt` and renamed to `.env.local` (gitignored). The Discovery API accepted the `YYYY-MM-DDTHH:mm:ssZ` dates and the `geoPoint` geohash: HTTP 200, 60 events within 25 km of Austin, 15 used (Moody Center, Stubb's, Emo's). Events carry no publish date, so they have `publishedAt` undefined. One event reached the Austin city top 10.
- Slow first load fixed: `gather()` uses `settleJobs()` (`settle.ts`): GDELT is a slow source that gets 4 s after the fast sources finish, then the response goes out without it (its cache still fills for the next request). Austin city dropped from about 15-20 s to 5 s on a cold server (Lockhart nearby with widening: 9 s).
- GDELT 429 handling: after a failure GDELT is not called for 3 minutes (`coolUntil`), failing fast without waiting in the 5.2 s queue. Responses missing a source (`partial`) are cached for 60 s instead of 15 min, so a transient failure heals quickly (`cached()` accepts a ttl function).
- UI: scope pills and the Adjust link are at least 44 px (measured in the browser at 375 px: no touch target under 44 px, no horizontal overflow). Empty list with failed sources now says sources are not responding; the partial banner shows only when there are trends.
- +10 tests (settle, cache ttl function, GDELT cooldown).

## In progress
- Nothing.

## Next
- Production currently has zero local feeds (none `checked`). Options: add open-license or government feeds with human-readable links, or later get written permission. State scope now has NWS alerts (see Done).

## Blocked
- (Ticketmaster is no longer blocked: key supplied and verified, see Done.)
- `NEWSCATCHER_API_KEY` not supplied: compare-news script skipped; local filter / Localized News plan inclusion unverified.

## Decisions
- User override: max 2 parallel agents; memory gating relaxed ("be aggressive"). Memory hit 0.8 GB free during `npm ci`; no crash.
- Work stays in the nested folder `nearswell/`; files not moved.

## Feed terms (unverified unless stated)
- austin-monitor: REMOVED 2026-11-09. Its republishing guidelines allowed credited republishing (judgment call on headlines), but the feed is frozen at the source (last build 12 Nov 2025). Re-add if it resumes.
- All 10 remaining feeds (kxan, kvue, wfaa, kut, nbcdfw, fox4, cbs-texas, dmagazine, dallas-observer, texas-tribune): unverified. Terms are personal/non-commercial use only, or no terms found, or the terms page returned 403/404 to automated fetch. No explicit permission found.
- GDELT (https://www.gdeltproject.org/about.html): commercial use allowed, no fee; any use or redistribution must credit the GDELT Project and link to https://www.gdeltproject.org/. Reported by a subagent, read once; not independently re-read.

## Verification log
- 2026-11-09 `npx tsc --noEmit` on untouched new source files: clean.
- 2026-11-09 `npx vitest run --maxWorkers=2 src/lib/sources`: 5 files, 50 tests pass.
- 2026-11-09 `npx eslint src/lib/sources`: clean after fix.
- 2026-11-09 Gates: `npx tsc --noEmit` clean; `npx eslint src scripts` clean; `npx vitest run --maxWorkers=2`: 6 files passed, 1 skipped (live), 61 tests passed, 2 skipped.
- 2026-11-09 `npm run feeds:check` (agent): 11/11 feeds HTTP 200 with items, exit 0 (austin-monitor newest item 369 days old).
- 2026-11-09 Quick e2e `RUN_LIVE=1 npx vitest run src/lib/live.smoke.test.ts`: 2/2 pass in 44s (Austin city, `local-feeds` in sourcesUsed; Lockhart nearby 5 km returns data).
- 2026-11-09 Full e2e: `npm run build` OK (twice); `next start -p 3187` with `ENABLE_GOOGLE_NEWS=false` (port 3100 was already taken by another process, left alone). `/api/trends` for Austin city, Austin nearby 25 km and Lockhart nearby 5 km (widened to 60 km): HTTP 200, 10 trends each, `local-feeds` in sourcesUsed, no empty titles, no non-http(s) links, no raw entities after the fix. `/` and `/privacy` HTTP 200. UI not viewed in a browser.
- Unverified: GDELT showed in `failedSources` on later calls (likely its 1 request per 5 s limit after repeated test calls; cause not confirmed). Ticketmaster and NWS were not exercised live (no key; NWS has no alerts to show unless active). With Google News on, results mixed in google-news.
- 2026-11-09 After GDELT fix: tsc clean, eslint clean, full vitest 7 files passed / 1 skipped, 67 tests passed / 2 skipped. Live Austin city probe (temporary test, not committed) looked on-topic. Full build and server e2e not re-run after this change.
- 2026-11-09 After steps 1-3: tsc clean, eslint clean, vitest 7 files passed / 1 skipped, 68 tests passed / 2 skipped. `feeds:check` 10/10 ok, exit 0; with `--max-age-days=0.1` it printed STALE rows and exited 1. `npm run build` OK. Server e2e (`ENABLE_GOOGLE_NEWS=false`, port 3187): Austin city, Austin nearby 25 km and Lockhart nearby 5 km all HTTP 200 with 10 trends, local-feeds in sourcesUsed, no bad titles or links; `/` and `/privacy` 200; privacy HTML contains the GDELT link and credit. GDELT showed as failed on all three calls because it answered HTTP 429 (confirmed with a direct request): temporary rate limit from repeated testing, not a code fault; the GDELT-filtered output was last seen working in the earlier probe. UI not viewed in a browser.
- 2026-11-09 Rate limiting: tsc, eslint clean; vitest 8 files passed / 1 skipped, 76 tests passed / 2 skipped. Built server: 33 calls to `/api/trends` with one x-forwarded-for: 30 x 400 (bad lat) then 3 x 429 with retry-after; a second client still got 400.
- 2026-11-09 Browser check: Austin nearby 25 km first load took roughly 15-20 s (cold server, GDELT queue); results listed 10 trends. Tab buttons (Nearby/City/State/Country) are 39 px tall and the Adjust button is 19 px tall, below the usual 44 px touch target. No visual review: screenshots were not available.
- 2026-11-09 Production-mode server e2e (`next start`, unverified feeds off): Austin city returned no trends and sources [] (GDELT answered HTTP 429 at the time, so nothing else supplied data); Austin nearby 25 km returned only google-trends; state scope worked with the NWS row present (then removed). Gate unit tests pass. tsc, eslint clean; vitest 8 files passed / 1 skipped, 79 tests passed / 2 skipped.
- Observed: GDELT answered HTTP 429 to this machine at about 20:48 and again at about 21:30 and 21:36 after repeated testing (not probed in between). With no local feeds in production, GDELT is the main local-news source, so its availability decides whether a place shows anything. Not solved.
- 2026-11-09 State NWS alerts: tsc, eslint clean; vitest 8 files passed / 1 skipped, 85 tests passed / 2 skipped. Live Texas state probe (temporary test, not committed): sources google-trends, local-feeds, weather-alerts; gdelt failed (429). Not checked: that every alert office link resolves (one sample alert had only the weather.gov homepage as web). The state top 10 was mostly sports items from Google Trends.
- 2026-11-09 Resilience and UI work: tsc clean; eslint clean (one unused import fixed); vitest 11 files passed / 1 skipped, 95 tests passed / 2 skipped. Live Ticketmaster probe (temporary test): OK items=15, raw call HTTP 200. Built server (feeds on via ALLOW_UNVERIFIED_FEEDS=true, GDELT in 429 cooldown): Austin city 200 in 5 s with local-feeds + ticketmaster, partial=true; Lockhart nearby 5 km 200 in 9 s. Browser at 375 px: no touch target under 44 px, no overflow. Not exercised visually: the empty-state message (no way to force an empty list), and screenshots remain unavailable. GDELT itself was still rate-limited, so the filtered GDELT output was not re-seen.
- 2026-11-09 Deploy prep: added `outputFileTracingIncludes` for `data/places.json` and `data/feeds.json`; build OK and both files appear in the traces of `/api/trends`, `/api/places` and `/c/[slug]`. Created private repo https://github.com/shivapkarnekanti-svg/nearswell and pushed `main` (checked first: key not in history or tracked files, `.env*` ignored except `.env.example`). Not deployed yet: the Vercel import, env vars and first-deploy check are done by the user (see README, Deploying).
