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

## In progress
- Nothing.

## Next
- `feeds:check` does not flag stale feeds. `austin-monitor` returns 12 items but the newest is 369 days old, and it is the only feed with `termsStatus: "checked"`. Consider dropping it or adding a staleness limit.
- Get written permission from the other 10 publishers, or drop their feeds, before launch.
- Show the GDELT credit and link in the UI.

## Blocked
- `TICKETMASTER_API_KEY` not supplied: live Ticketmaster call (date format `YYYY-MM-DDTHH:mm:ssZ`, `geoPoint`) not verified.
- `NEWSCATCHER_API_KEY` not supplied: compare-news script skipped; local filter / Localized News plan inclusion unverified.

## Decisions
- User override: max 2 parallel agents; memory gating relaxed ("be aggressive"). Memory hit 0.8 GB free during `npm ci`; no crash.
- Work stays in the nested folder `nearswell/`; files not moved.

## Feed terms (unverified unless stated)
- austin-monitor: CHECKED (judgment call). Republishing guidelines say free to read and republish with credit and link; no selling or ads against the story, no syndication platforms, no scraping. Headline use not named; treated as a subset. Re-check if Nearswell monetizes.
- All other 10 feeds (kxan, kvue, wfaa, kut, nbcdfw, fox4, cbs-texas, dmagazine, dallas-observer, texas-tribune): unverified. Terms are personal/non-commercial use only, or no terms found, or the terms page returned 403/404 to automated fetch. No explicit permission found.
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
