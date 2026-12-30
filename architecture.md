# Architecture

Client-only Vite/React PWA for 10th Planet warmup recall training. No trainee accounts and no progress backend. Train quizzes a deck over local video; Review watches the same video without a quiz. The tagger is the exception: an admin Google login gates saves.

## Stack

| Layer | Choice |
|--------|--------|
| Build | Vite 8 + React 19 + TypeScript + Tailwind CSS v4 |
| Packages | pnpm (`packageManager` in `package.json`) |
| Router | TanStack Router (`src/router.tsx`) |
| State | XState 5 `appMachine` + singleton `appActor` |
| Persistence | `localStorage` key `tp_progress` (and other `tp_*` prefs) |
| Analytics | gtag + `src/utils/analytics.ts` |
| Media | `/videos/{deckId}.mp4` under `public/videos/`. The service worker does not cache them. Stills are `/posters/{deckId}/`. |
| Tagger API | `server/main.ts` on :3101. Google OAuth, HMAC bearer. Warmup catalog in SQLite (`WARMUP_DB`) |

## Entry

```
src/main.tsx
  → RouterProvider(router)
       RootLayout (max-w-[520px] shell, Outlet, footer)
         appActor started from src/appActor.ts
```

There is no `App.tsx`. Live home is `ScheduleHomeScreen` (not unwired `HomeScreen.tsx`).

## State machine

**File:** `src/appMachine.ts`  
**States:** `home` | `training` | `review` | `completed`

| Event | Effect |
|--------|--------|
| `START_DECK` | → `training`; build `session`; `preview: false` |
| `START_PREVIEW` | → `training`; `preview: true`; optional in-memory timestamps |
| `START_REVIEW` | → `review`; `session: null` |
| `OPTION_CLICK` | advance quiz; last move → `completed` via `completeSession` |
| `TAP_OUT` | reset session streak to 0 |
| `REQUEST_EXIT` | → `home` + clear session |
| `GO_HOME` | → `home` without clearing session |
| `RESTORE_COMPLETED` | `home` → `completed` when locked session + `finalAttempt` exist |
| `RESET` / `CANCEL_RESET` | two-step wipe of progress + storage |

### Session vs Progress

- **Session** (`types/domain.ts`): in-memory quiz only (`moveSequence`, streaks, options, timing, `locked`, optional `finalAttempt`). Not persisted as a blob.
- **Progress** (`ProgressMap`): per-deck `bestStreak`, `lastAttemptDate`, `attempts[]`. Loaded at init; written when `context.progress` changes via `appActor` → `saveProgress`.
- Progress updates on last-move `OPTION_CLICK` **unless** `preview === true`.
- Review never creates a session and never writes progress.

```mermaid
stateDiagram-v2
  [*] --> home
  home --> training: START_DECK / START_PREVIEW
  home --> review: START_REVIEW
  home --> completed: RESTORE_COMPLETED
  training --> completed: OPTION_CLICK (last)
  training --> home: REQUEST_EXIT
  training --> review: START_REVIEW
  review --> training: START_DECK
  review --> home: REQUEST_EXIT
  completed --> home: GO_HOME / REQUEST_EXIT
  completed --> training: START_DECK
  completed --> review: START_REVIEW
```

## Routes

| Path | View |
|------|------|
| `/` | `ScheduleHomeScreen` (`week`); may redirect to `/series/$letter` |
| `/series/$letter` | `ScheduleHomeScreen` (`week`) |
| `/all` | `ScheduleHomeScreen` (`all`) |
| `/progress` | `ProgressScreen` |
| `/privacy` | `LegalPage` (Privacy Policy) |
| `/terms` | `LegalPage` (Terms of Service) |
| `/$deckId` | `ProgressScreen` (per-deck) |
| `/$deckId/training` | `TrainingSessionView` → dusk2 train |
| `/$deckId/review` | `CinemaReviewView` → `CinemaOverlay` |
| `/$deckId/completed` | `TrainingSessionView` (locked / end card) |
| `/beta-test/*` | old beta links. `…/review` redirects to `/$deckId/review`, the rest to that warmup's menu |
| `/admin` | `CatalogMockView` (WordPress-style catalog editor backed by SQLite) |
| `/tagger/$warmup/$mode` | `TaggerView` (`edit` \| `train` \| `review`). No admin token reloads to Google before the view mounts, unless this tab just logged out |

The GitHub Pages build copies the app shell to `dist/<route>.html` and `dist/<route>/index.html` for each app route (`vite/routeShells.ts`), so deep links return HTTP 200. Warmup ids come from `server/seed.sql`: a warmup added in `/admin` returns 404, and still renders, until you regenerate the seed and deploy. Other paths return 404.

Train routes guard on `appActor` state + matching deck. URL alone is not enough. Review has no session, so its URL opens it directly.

## Modes

| Mode | Machine | Session | Progress write | UI |
|------|---------|---------|----------------|-----|
| Train | `training` | yes | on complete (non-preview) | `BleedDusk2Overlay` quiz |
| Review | `review` | no | no | `CinemaOverlay` full sequence |
| Completed | `completed` | locked + `finalAttempt` | already written | `Dusk2CompleteOverlay` |
| Preview | `training` + `preview` | yes | no | same train UI inside tagger (isolated machine) |
| Tagger | `taggerMachine` (+ local preview machine) | N/A for edit | not global `tp_progress` | edit uses a full desktop viewport; train/review keep phone frames |
| Catalog | `/admin` SQLite via the API | N/A | admin bearer | edit entry title and section; add sections and entries |

Train → Review confirms via `ReviewConfirmPopover` and drops the in-flight attempt. Review → Train is immediate `START_DECK`. Both switches replace the history entry, so Back leaves the warmup. ✕, Escape, Home, Try again and Next add no entry either: a warmup has one entry at a time, which remembers the menu it came from (`closeWarmup` in `src/router.tsx`). Closing leaves that menu once. Closing Review, or Back from it, restores that menu with its viewed week and scroll, also when search opened a deck from another series. After a direct link or a reload, Review closes to the deck's own series. Train closes to All or the deck's own series.

Untagged decks stay on the schedule. Review plays the clip. Train stays disabled on the row and in review until at least one move has a start time.

```mermaid
sequenceDiagram
  participant User
  participant UI
  participant Actor as appActor
  participant Router
  participant Overlay as CinemaOverlay

  User->>UI: Review (home)
  UI->>Actor: START_REVIEW(deckId)
  Note over Actor: state=review, session=null
  UI->>Router: /$deckId/review
  Router->>Overlay: CinemaReviewView
  Overlay-->>User: video + scrub + move list

  User->>Overlay: Train
  Overlay->>Actor: START_DECK
  Note over Actor: state=training, session created
  Router-->>User: /$deckId/training
```

## Data

| Concern | Source |
|---------|--------|
| Series / decks / moves | SQLite via `GET /api/catalog`. Empty databases load `server/seed.sql`. `openCatalog` runs versioned TS migrations (`schema_migrations`). Attack Series, Ramey Flow, Marvin Flow, and Preschool Flow live in section `special-flow` (Special Flows). Letter decks stay on A-H |
| Week rotation | `src/data/warmupSchedule.ts` |
| Move timestamps | SQLite `moves.start_sec`. `src/data/moveTimestamps.ts` is a cache `applyCatalog` fills (`null` = untagged) |
| Video URL | `src/utils/deckVideo.ts` → `/videos/{id}.mp4` and `/posters/{id}/{open or move}.webp` |
| Domain types | `src/types/domain.ts` |
| Progress key | `tp_progress` |

## UI surfaces

| Surface | Components |
|---------|------------|
| Home / schedule | `ScheduleHomeScreen`, `DeckRow`, heat bars. Every week pill is a button. A rest pill returns to today's week home. |
| Legal pages | `LegalPage` at `/privacy` and `/terms`, linked from the shared footer. |
| Review cinema | `CinemaReviewView` → `CinemaOverlay` |
| Train cinema | `TrainingSessionView` → `Dusk2TrainingView` → `BleedDusk2Overlay` |
| Complete | `Dusk2CompleteOverlay` when `session.locked` |
| Progress | `ProgressScreen` |
| Confirms | `Popover` family (`ReviewConfirmPopover`, reset, WhatsNew, …) |

Cinema overlays are full-bleed (`position: fixed; inset: 0`) within the app viewport. On mobile they use the browser viewport; at desktop widths routes use a centered 430×932 portrait surface, uniformly scaled to fit the window, with scrolling inside that surface. The tagger editor fills the desktop viewport instead; its embedded train/review previews remain phone-framed.

## Persistence boundary

```mermaid
flowchart LR
  subgraph client
    Machine[appMachine]
    Session[Session in memory]
    Progress[ProgressMap]
    Video[public/videos MP4]
    Decks[static decks + timestamps]
  end
  LS[(localStorage tp_progress)]
  Machine --> Session
  Machine --> Progress
  Progress --> LS
  Machine --> Decks
  Machine --> Video
```

No server for train/review progress. Warmup content (sections, titles, moves, timestamps, notes) is SQLite on the API. The trainer fills `decks.ts`, `moveTimestamps.ts`, and `warmupNotes.ts` from `GET /api/catalog`. The service worker does not cache that response. The fetch uses `cache: "no-store"` and the response sends `Cache-Control: no-store`. A saved `tp_catalog` cache is applied and shown before that fetch. A failed or aborted fetch leaves the cache in place. When the response JSON differs, the schedule repaints and the actor deck list is replaced. An in-progress session is left as it is. A first visit with no cache and no API shows catalog unavailable.

## Tagger admin

Google login uses the same arctic authorization-code flow as Qalm (`server/main.ts`). A tagger route with no usable `tp_admin_token` (missing or past `exp`) shows the sign-in screen. Google starts only when Sign in with Google is clicked. An OAuth hash (`admin_token` or `admin_error`) stays on the page so the token can be stored. `not_admin` and `not_verified` stay on the sign-in screen. Log out and a 401 clear the token and stay on the sign-in link (`tp_tagger_signed_out` in sessionStorage). Only emails in `ADMIN_EMAILS` get a token. The token is an HMAC bearer (`tp_admin_token` in localStorage), not a cookie, because prod Pages (`https://openthesystem.app`) and the API (`https://10p-api.qalm.work`) are different sites.

Unsaved tagger JSON stays in `tp_tagger_json_drafts` (one string per deck) until the parsed moves match the live catalog, Save succeeds, or Reset. A Save response clears only the JSON that was sent, so a later edit made while that request is in flight stays in the draft. Warmup note drafts stay in `tp_tagger_note_drafts`. `tp_tagger_move_names` is no longer written.

| Place | Browser | Callback | Save |
|-------|---------|----------|------|
| Local | `http://localhost:5174` | same origin, Vite proxies `/auth` and `/api` to `:3101` | SQLite `WARMUP_DB` |
| Tailscale | `https://warmups.<tailnet>.ts.net` | same origin. `dev:tailscale` runs `tailscale serve --service=svc:warmups --https=443` and proxies to Vite on `:5174` | SQLite `WARMUP_DB` |
| Prod | `https://openthesystem.app` | `https://10p-api.qalm.work/auth/google/callback` | SQLite on the API host |

`/admin` uses the same bearer for catalog writes. `GET /api/catalog` is public. The GitHub Contents API is not used.

Local: Vite stays on `http://localhost:5174` (`strictPort`, including preview and Tailscale serve). `pnpm run dev` and `pnpm run dev:tailscale` start the API on :3101 when that port is closed (`scripts/dev.mjs` runs `pnpm run server` and waits until it accepts connections). A process already listening there is left running, including a stale bundle. `pnpm run server` still starts the API alone. See `.env.example`. Prod is systemd unit `10p-api` on the Qalm droplet (`10p-api.qalm.work` → nginx → `127.0.0.1:3101`). Env is `/etc/10p-api.env` (no `--env-file`). The bundle lives at `/var/www/10p-api/dist-server/main.js` and the database at `/var/www/10p-api/data/warmups.sqlite`. Ship that bundle over SSH as `deploy` (`ssh -i ~/.ssh/digital_ocean_iknowai deploy@192.241.132.222`), then `sudo systemctl restart 10p-api`. `deploy` can write `dist-server` and restart that unit only. The process still runs as `tenp` (`nologin`). `deploy` has no password login. An empty database loads `server/seed.sql` on first start. Databases that already have sections keep their other rows. On startup, Attack Series, Ramey Flow, Marvin Flow, and Preschool Flow are cleared off section A so they list under Named Flows. `server/seed.sql` is regenerated from the local catalog when tags are published. Owner copies of `data/warmups.sqlite` go to the private repo `0xreentrant/10pwarmups-db` via `scripts/backup-db.sh` (`DB_BACKUP_REPO` overrides the remote). A clone does not need that repo.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-16 | App deep links have static shells and return HTTP 200 on GitHub Pages. |
| 2026-12-16 | Beta test is gone: its routes, landing page and demos. Its old links redirect. |
| 2026-12-08 | Tagger edit uses a full desktop viewport; embedded train/review previews remain phone-framed. |
| 2026-12-08 | Privacy Policy and Terms of Service are available at `/privacy` and `/terms`, linked in the shared footer with static route shells for GitHub Pages. |
| 2026-10-07 | Tagger admin Google login locally. Prod droplet deploy is the next step. |
| 2026-10-08 | Package manager is pnpm. `package-lock.json` is gone. |
| 2026-10-08 | `/admin` catalog mock. Edits stay in the tab. Tagger header links to it. |
| 2026-10-08 | `/admin` catalog mock uses a WordPress admin layout (list, edit, sections). |
| 2026-10-09 | Warmup catalog is SQLite on the API. Contents API and file rewrites are gone. |
| 2026-10-09 | Prod API is live at `https://10p-api.qalm.work` (systemd `10p-api` on the Qalm droplet). |
| 2026-10-21 | Tagger routes reload to Google sign-in before the view mounts when no admin token is stored. |
| 2026-10-22 | Tagger log out stays on the sign-in link. It does not start Google, which was signing the same account straight back in. |
| 2026-10-22 | Review no longer samples a second copy of the clip for an ambient wash. The wash sat behind the full-bleed video. |
| 2026-10-22 | C4 move times are in the offline seed, copied from SQLite. |
| 2026-10-22 | Tagged clips have a keyframe at each move mark. A1 keeps the original pictures except the groups of pictures that contain a tag. |
| 2026-10-22 | The service worker no longer caches `/videos/*.mp4`. |
| 2026-10-22 | Review and train show a still and a spinner until the video frame is presented. |
| 2026-10-22 | Unsaved tagger edits stay in `tp_tagger_json_drafts` until they match the catalog, Save, or Reset. |
| 2026-10-22 | A late tagger Save clears only the JSON that was sent. A newer unsaved edit stays in the draft. |
| 2026-10-22 | Empty catalog databases load `server/seed.sql`. Client deck, timestamp, and note modules are caches. A first visit with no cache and no API shows catalog unavailable. |
| 2026-10-28 | `dev` and `dev:tailscale` start the API on :3101 when nothing is listening. An API that is already up is left running. |
| 2026-10-28 | Tagger shows the sign-in screen when the admin token is missing or expired. It does not open Google until Sign in is clicked. |
| 2026-10-28 | Vite dev, preview, and Tailscale serve stay on port 5174. |
| 2026-10-28 | `dev:tailscale` advertises `svc:warmups` on HTTPS 443. The MagicDNS URL has no port. |
| 2026-10-29 | Tagger keyboard nudge can be cleared while typing. An empty field keeps the last value until a number is entered. |
| 2026-10-29 | Escape closes the tagger settings menu. |
| 2026-10-29 | Untagged decks stay on the schedule for review. Train stays disabled until a move is tagged. |
| 2026-10-29 | Current catalog tags are in `server/seed.sql`. Owner SQLite backups go to private `0xreentrant/10pwarmups-db`. |
| 2026-10-31 | Attack Series, Ramey Flow, and Marvin Flow have no section. They show under Named Flows. A null `warmups.section_id` is allowed. |
| 2026-10-31 | Every week pill is a button. A rest pill returns to today's week home. |
| 2026-10-31 | `GET /api/catalog` is not cached by the service worker or the browser. A newer catalog repaints the schedule. |
| 2026-10-31 | Prod API deploys use SSH user `deploy`. The process still runs as `tenp`. |
| 2026-11-22 | Preschool Flow is a Named Flow (`preschool-flow` / PF) with a deck video. |
| 2026-11-25 | Catalog uses in-process `schema_migrations`. Special Flows is section `special-flow`; slug warmups attach on migrate (seed unchanged). |
| 2026-12-04 | Desktop routes render in a centered 430×932 portrait viewport, uniformly scaled to fit the window; mobile keeps its natural viewport. |

## Authoritative files

| Piece | Path |
|-------|------|
| Entry | `src/main.tsx` |
| Routes | `src/router.tsx` |
| Machine | `src/appMachine.ts` |
| Actor | `src/appActor.ts` |
| Types | `src/types/domain.ts` |
| Decks | `src/data/decks.ts` (cache filled by `applyCatalog`; live data is SQLite) |
| Catalog | `server/catalogDb.ts` |
| Dev entry | `scripts/dev.mjs` |
| Schedule | `src/data/warmupSchedule.ts` |
| Timestamps | `src/data/moveTimestamps.ts` |
| Video helper | `src/utils/deckVideo.ts` |
| Review UI | `src/components/cinema/review/CinemaOverlay.tsx` |
| Train UI | `src/components/cinema/dusk2/BleedDusk2Overlay.tsx` |

## Product constraints (from PRODUCT.md)

- Recall over playback: video supports the quiz loop; Review is learn-the-flow, not the core loop.
- One-handed gym use; stay in flow with popovers over full navigations.
- Progress and heat visuals live on home/progress, not inside Review.
