# Nearswell progress

## Done
- Baseline commit 302ebe4 (code as found; project root is `D:\dev\Nearswell\nearswell`, nested).
- `npm ci` OK (398 packages). `scripts/memwatch.ps1` written; runs hidden, logs to `.mem.log`.
- WP-A: 42 unit tests (rss, localFeeds, nwsAlerts, ticketmaster). Sources suite: 5 files / 50 tests pass. Fixed `prefer-const` lint in `ticketmaster.ts` geohash.
- WP-C: feed terms research recorded in `data/feeds.json`.

## In progress
- WP-B: `scripts/check-feeds.mjs`, `feeds:check`, `src/lib/live.smoke.test.ts` (agent running).

## Next
- Wave 2: full gates, docs (README, .env.example), quick e2e, full e2e.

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
