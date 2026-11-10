# Nearswell progress

## Done
- Baseline commit 302ebe4 (code as found; project root is `D:\dev\Nearswell\nearswell`, nested).
- `npm ci` OK (398 packages). `scripts/memwatch.ps1` written; runs hidden, logs to `.mem.log`.

## In progress
- Wave 1: WP-A tests, WP-B scripts, WP-C feed terms research (max 2 agents at once, per user).

## Next
- Wave 2: gates, docs, quick e2e, full e2e.

## Blocked
- `TICKETMASTER_API_KEY` not supplied: live Ticketmaster call (date format, geoPoint) skipped.
- `NEWSCATCHER_API_KEY` not supplied: compare-news script skipped.

## Decisions
- User override: max 2 parallel agents; memory gating relaxed ("be aggressive"). Memory was at 0.8 GB free during `npm ci`; no crash.
- Work stays in the nested folder `nearswell/`; files not moved.

## Verification log
- 2026-11-09 `npx tsc --noEmit` on untouched new source files: clean (no errors).
