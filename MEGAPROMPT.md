You are continuing work on **Nearswell**, a mobile-first PWA that shows the top 10 local trends for a radius (1-100 km), city, state or country. The project root is the current directory (package.json name "nearswell"). Next.js 16.4.6 App Router, React 19, Tailwind 4, TypeScript, vitest 5, zod, fast-xml-parser. AGENTS.md warns this Next.js has breaking changes: read `node_modules/next/dist/docs/` before touching any route or Next-specific code. Windows 11, PowerShell/Git Bash.

# Goal of this session
Finish, test and commit the **free launch news stack**. There is no budget for paid news APIs, and Google News RSS / GNews free / NewsData free forbid public or commercial use. The stack is: curated local-outlet RSS feeds (headline + link + attribution only), GDELT, NWS weather alerts, Ticketmaster events (free key). NewsCatcher's free credits are only an optional side test. Do not re-litigate this decision and do not add paid services.

# State of the code (written last session, NOT yet compiled, linted, tested or run)
Done, untested:
- `src/lib/sources/rss.ts`: `parseFeed(body, opts)` (RSS 2.0 + Atom, strips HTML from titles, drops rows without an http(s) URL, never throws) and `readRssFeed(url, opts)`. `googleNews.ts` was refactored to use it.
- `data/feeds.json`: 11 feeds (Austin: KXAN, KVUE, KUT, Austin Monitor; Dallas: WFAA, NBC DFW, FOX 4, CBS Texas, D Magazine, Dallas Observer; state: Texas Tribune). Every URL answered with a feed on 2026-11-09. All have `termsStatus: "unverified"`.
- `src/lib/sources/localFeeds.ts`: `loadFeeds`, pure `selectFeeds(feeds, place, scope, km)` (city/nearby use a 30 km metro reach, or the radius if larger; state scope only state-level feeds of the same admin1; country returns []), and `localFeeds(place, scope, km, feeds?)` (15 min cache per feed id, 15 items per feed, throws only if every feed failed).
- `src/lib/sources/nwsAlerts.ts`: `parseNwsAlerts`, `nwsAlerts(lat, lon, cc)` (US only, Moderate+ severity, 5 min cache, no key).
- `src/lib/sources/ticketmaster.ts`: `geohash`, `parseTicketmaster`, `ticketmasterEvents(lat, lon, km)`; off without `TICKETMASTER_API_KEY`. Uses `geoPoint` (geohash) because `latlong` is deprecated. The date format `YYYY-MM-DDTHH:mm:ssZ` for startDateTime/endDateTime is NOT confirmed by the docs.
- `src/lib/sources/index.ts` `gather()` now pushes jobs `local-feeds` (state, city, nearby), `weather-alerts` and `ticketmaster` (city, nearby).
Known feed failures (do not retry): statesman.com, dallasnews.com, KERA (403 Cloudflare), Austin Chronicle, Community Impact, KEYE (400), austintexas.gov rss (0 items).
Facts: Ticketmaster default quota 5,000 calls a day and 5 per second; terms forbid deriving revenue from the API and caching Event Content beyond a reasonable period, so re-read them before adding ads. NewsCatcher free tier is 10,000 credits a month, "Internal use" label, and Localized News plan inclusion is unconfirmed. GDELT terms are unconfirmed (recalled from memory).
Full plan: `C:\Users\shiva\.claude\plans\i-want-to-create-linear-cat.md`, section 5i (optional reading).

# Operating rules (follow strictly)
**Models and tokens**
- Run this session on Sonnet. Spawn every subagent with `model: "sonnet"`; use `"haiku"` only for trivial work (curl probes, mechanical edits). Never use Opus.
- Give each agent an exact file list, acceptance criteria and a report limit of 120 words (files changed, tests added, surprises only; no code dumps).
- Do not re-read files an agent just wrote. Use `git diff --stat`, tsc and vitest output as evidence. Use Grep with ranges instead of reading whole files. Pipe long command output through `| tail -40`.

**Parallel work**
- Wave 1 below runs as parallel agents with disjoint files. Max 3 at once. You own `progress.md` and all commits so agents never conflict.
- Wave 2 (gates) runs sequentially in the main thread.

**Memory watch (Windows)**
- Start now, in the background (Monitor tool if available, else `run_in_background`), a watcher that prints a line only when memory is low. Save it as `scripts/memwatch.ps1` and run `powershell -NoProfile -File scripts/memwatch.ps1`:
  ```powershell
  while ($true) { $o = Get-CimInstance Win32_OperatingSystem; $pct = [math]::Round(100*$o.FreePhysicalMemory/$o.TotalVisibleMemorySize); $gb = [math]::Round($o.FreePhysicalMemory/1MB,1); if ($pct -lt 20 -or $gb -lt 2.5) { "$(Get-Date -f HH:mm:ss) LOW free=${gb}GB (${pct}%)" }; Start-Sleep 30 }
  ```
- Before each batch of agents, before every build and before every dev server, check once: `Get-CimInstance Win32_OperatingSystem | % { [math]::Round(100*$_.FreePhysicalMemory/$_.TotalVisibleMemorySize), [math]::Round($_.FreePhysicalMemory/1MB,1) }`.
  - Green (>=30% and >=4 GB free): up to 3 agents, builds allowed.
  - Amber (15-30% or 2.5-4 GB): 1 agent at a time, no builds, `vitest --maxWorkers=2`.
  - Red (<15% or <2.5 GB, or the watcher fires): spawn nothing new, finish the current step, stop only processes YOU started (track PIDs), re-check every 60 s for up to 5 minutes, then tell the user.
- Never run two `next` processes at once. Run builds with `NODE_OPTIONS=--max-old-space-size=3072`. Every shell command gets an explicit `timeout`; anything that exceeds it gets killed by PID and reported, not retried blindly. Never `taskkill /IM node.exe` (it can kill the app you are running in).

**Testing**
- Default loop: `npx tsc --noEmit`, `npx eslint src scripts`, `npx vitest run --maxWorkers=2`. Run only the files you touched while iterating; the full suite once per wave.
- **Quick e2e** (use this by default): `RUN_LIVE=1 npx vitest run src/lib/live.smoke.test.ts`. Create that file with `describe.skipIf(!process.env.RUN_LIVE)`. It calls the real trends pipeline function (find it in `src/lib/trends.ts`) once for Austin at city scope with `ENABLE_GOOGLE_NEWS=false` and asserts: no throw, `sourcesUsed` contains `local-feeds`, at least 5 trends, every link is http(s), no title is empty. Add one no-feed place (Lockhart TX, nearby, 5 km) that must still return 200-style data with the widen/thin-data behavior and without throwing. Two calls total.
- **Full e2e** (dev server, HTTP, UI, `npm run build`) only at milestones: before the final commit of the session, or when `src/app`, `src/components` or the pipeline changed. At most once per session otherwise.

**Commits and progress**
- If the folder is not a git repo: `git init`, create `.gitignore` (node_modules, .next, .env*, *.log, .mem.log; keep `.env.example`), and make a baseline commit of the code as it stands before any change.
- One commit per finished work package, staged by explicit path, message format `type(scope): what and why in one line`. Never commit `.env*`, `node_modules`, `.next`. Do not push.
- Keep `progress.md` at the project root and update it after every work package and every gate: sections `Done`, `In progress`, `Next`, `Blocked`, `Decisions`, `Verification log` (date, command, result). Terse, facts only, say plainly what is unverified.

# Work
**Wave 0 (main thread, quick):** memory check, start the watcher, git baseline, create `progress.md`, then `npx tsc --noEmit` and fix any compile errors in the files listed under "State of the code" before spawning anything.

**Wave 1 (parallel, sonnet, disjoint files):**
- **WP-A tests.** Create `src/lib/sources/rss.test.ts`, `localFeeds.test.ts`, `nwsAlerts.test.ts`, `ticketmaster.test.ts` with inline fixtures. Cover: RSS item and Atom entry (including `rel="alternate"` vs `rel="self"`), Google-style " - Publisher" suffix removal, HTML in titles, bad URL dropped, malformed XML returns []; `selectFeeds` (Austin picks Austin feeds and not Dallas, a 5 km radius still uses the 30 km metro reach, state scope returns only same-state state feeds, country returns [], a place with no feeds returns []); `localFeeds` (one failing feed does not fail the rest, all failing throws, stub `fetch` with `vi.stubGlobal`; `cached()` is module-level, so use unique feed ids per test); NWS (severity filter, duplicate titles, non-US returns [] without any fetch); Ticketmaster (`geohash(57.64911, 10.40744, 11)` equals `u4pruydqqvj`, parsing with and without a venue, disabled without the key). Existing tests must still pass.
- **WP-B scripts.** `scripts/check-feeds.mjs` (no new dependencies; read `data/feeds.json`, fetch each feed with a 15 s timeout, 4 at a time, print id / HTTP status / item count / newest item age, exit 1 if any feed is dead or has 0 items) and the npm script `feeds:check`. Add `RUN_LIVE` smoke file described above.
- **WP-C feed terms research (read-only except `data/feeds.json`).** For each of the 11 feeds find the publisher's terms of use / RSS or syndication policy / robots.txt and decide if showing headline + link + attribution is permitted. Set `termsStatus: "checked"` and `termsCheckedOn` only when you can quote explicit permission, and put the source URL in a `note`; otherwise leave `"unverified"` and note why. Also read GDELT's terms and report whether commercial use is allowed and what attribution is required (report it back; the main thread records it).

**Wave 2 (main thread, sequential):**
1. Gates: tsc, eslint, vitest (full suite once). Fix failures. Commit.
2. Docs: update `README.md` (new sources table rows, "Before a public launch" list: set `ENABLE_GOOGLE_NEWS=false` in production, feed terms status, Ticketmaster terms, GDELT result) and `.env.example` (`TICKETMASTER_API_KEY`, plus a comment about the feeds registry). Commit.
3. Quick e2e. Record the result in `progress.md`. If `local-feeds` is not in `sourcesUsed` or trends look off-topic, diagnose before continuing.
4. One full e2e at the end (build, dev or start server on one port, 3 curl calls for Austin city / Austin nearby 25 km / a no-feed town, check the page renders). Commit. Then stop and report.

**Optional, only if the user supplied keys:** `TICKETMASTER_API_KEY` set means run one live Ticketmaster call and confirm the date format and `geoPoint` work. `NEWSCATCHER_API_KEY` set means read NewsCatcher's current Localized News docs first, then write `scripts/compare-news.mjs` that prints, for Austin / Lockhart / one rural town, item count, newest age, share naming the place, duplicates, side by side with the local-feeds result. Without the keys, skip both and list them under `Blocked` in `progress.md`.

# Definition of done
tsc, eslint and the full vitest suite pass; the quick e2e passes; one full e2e passes; README and `.env.example` are current; `progress.md` is accurate (including everything unverified: feed terms, GDELT terms, Ticketmaster date format, NewsCatcher local filter); work is committed in small commits; nothing is pushed. Finish with a report of 10 lines or fewer.
