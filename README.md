# Vibe Mode

**Where are you right now?**

Eight little worlds, sixteen playlists — and any number of your own. Pick the
place you're in and the whole site becomes it: colours, typography, picture,
ambient motion, small jokes, and the music that belongs there.

Live at **https://vibe-mode.pages.dev**. The user guide — every feature, for
visitors and AI tools — is on the site at **[/docs](https://vibe-mode.pages.dev/docs)**
(`public/docs.html`; keep it true when a feature changes). This README is for
developers.

| Mode | id | What it is |
| --- | --- | --- |
| 🏠 Judaad House | `judaad-house` | Three engineers, one rented house, infinite jugaad |
| 🚇 Metro | `metro` | LED board, eleven minutes to yourself |
| 🚂 Indian Train | `indian-train` | Window seat, fields going by, chai every forty minutes |
| 🚕 Cab Wala | `cab-wala` | Back seat, wet glass, the city at 1am |
| 💼 Office | `office` | Second monitor, third coffee |
| 📻 Radio Wala | `radio-wala` | Dial ghumao, purane gaane, thoda sa static |
| 🚙 Gadi Wala | `gadi-wala` | Koi bhi gadi, full volume, sirf famous gaane |
| 🎓 College Wala | `college` | Last bench, attendance 61%, one earphone each |

---

## Contents

1. [Two kinds of visitor](#two-kinds-of-visitor)
2. [Quick start](#quick-start)
3. [Playlists and pictures live in D1](#playlists-and-pictures-live-in-d1)
4. [Customize](#customize)
5. [Accounts and devices](#accounts-and-devices)
6. [AI control](#ai-control)
7. [What is collected](#what-is-collected)
8. [The admin page](#the-admin-page)
9. [Keeping Cloudflare costs down](#keeping-cloudflare-costs-down)
10. [How to add a new mode](#how-to-add-a-new-mode)
11. [Architecture](#architecture)
12. [Server API](#server-api)
13. [Database tables](#database-tables)
14. [Deploying](#deploying)
15. [Keyboard shortcuts and links](#keyboard-shortcuts-and-links)
16. [Robots and AI crawlers](#robots-and-ai-crawlers)
17. [YouTube, accessibility and performance](#youtube-accessibility-and-performance)

---

## Two kinds of visitor

The site has exactly two tiers. Everything else follows from this table.

| | Not signed in (guest) | Signed in with Google |
| --- | --- | --- |
| Play music, switch modes, shortcuts | ✅ | ✅ |
| Customize modes, playlists, colours, pictures | ✅ in this browser | ✅ |
| Where their modes live | this one browser only | this browser **and** their account |
| Other browsers / devices | ❌ — no pairing, no links | ✅ sign in with Google on each one, as many as they like |
| AI assistant (Claude, ChatGPT…) | ❌ | ✅ personal MCP server |
| "Let AI control this tab" | ❌ | ✅ |
| Data sent to the server | **nothing** | cloud copy + usage records with their account |

A guest is completely private: the browser never calls `/api/visit`,
`/api/listen`, `/api/session` or any cloud endpoint. The only server calls a guest
makes are `/api/config` (the site's default playlists and pictures) and, if they
open the sign-in panel, `GET /api/google` (whether sign-in is set up). Neither
carries anything about them, and neither writes anything.

---

## Quick start

Requires **Node 20+**.

```bash
npm install
npm run dev              # http://localhost:5173 — reads /api from the live site (read-only)
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on :5173. `/api` is proxied to the live site |
| `npm run build` | Typecheck, then build to `dist/` |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm test` | Vitest — sanitisers, hooks, providers, every Function against a local D1 |
| `npm run preview` | Serve the production build |
| `npm run preview:cf` | Build, migrate a local D1, serve with Functions on :8788 |
| `npm run db:migrate` | Apply `migrations/` to the live D1 database |
| `npm run deploy` | Build and deploy to Cloudflare Pages |
| `npm run og` | Regenerate `public/og.png` (the share card) |

Verification before any commit: `npm run typecheck && npm run lint && npm test`.

On Windows run `npm test` from PowerShell, cmd or the VS Code terminal — not Git
Bash (its `/d/` drive path makes Vitest load twice and every test fails).

To work on the Functions and database locally, use `npm run preview:cf`. Seed the
local D1 from the live one:

```bash
npx wrangler d1 export vibe-mode --remote --table defaults --no-schema --output defaults.seed.sql
npx wrangler d1 execute vibe-mode --local --file=defaults.seed.sql
```

(`defaults.seed.sql` is gitignored — it holds playlist IDs.) For `/admin`
locally, put `MCP_ADMIN_TOKEN=…` in the gitignored `.dev.vars`.

---

## Playlists and pictures live in D1

**There are no YouTube IDs and no picture paths in the source code, and there is
no `.env`.** `src/music/playlists.ts` describes what each playlist *is* — name,
blurb, mood — and its type has no ID field, so pasting one in is a compile error.

What each playlist plays, and each mode's background, is a row in the `defaults`
table of the `vibe-mode` D1 database, served as `/api/config`:

| kind | id | value |
| --- | --- | --- |
| `playlist` | playlist id, e.g. `metro-vibes` | playlist id or link, or comma-separated video ids/links |
| `image` | mode id, e.g. `metro` | `/backgrounds/metro.avif` or an `https://` URL; `.mp4`/`.webm` play as a looping video |
| `poster` | mode id | still for a video-backed mode |

Change one in the Cloudflare dashboard (**D1 → vibe-mode → Console**), from a
terminal with `npx wrangler d1 execute vibe-mode --remote --command "…"`, or
by asking an AI assistant connected with the owner link (see [AI control](#ai-control)):

```sql
INSERT OR REPLACE INTO defaults (kind, id, value)
VALUES ('playlist', 'metro-vibes', 'PLb8zHNlPrRVJx9K2mHy0uzZ');
```

Visitors get it on their next load — no rebuild. A playlist must be **Public** or
**Unlisted**. A missing row never breaks anything: an unconfigured playlist
shows a setup hint, a mode with no picture shows its colour gradient. The last
answer is cached in localStorage so first paint never waits on the network.

---

## Customize

The **palette icon** (or **C**) opens Customize. Guests and signed-in visitors
both get all of it:

- **Modes** — create a blank one, copy, delete (built-ins go to a restorable
  bin), hide, reorder
- **Words** — name, status line, description, quotes, icon, heading font
- **Playlists** — add, rename, relink, remove, in any mode
- **Look** — upload a picture or paste a link, colours, atmosphere layers,
  status-readout text
- **Backup** — download everything as a file, restore it, or share one mode as
  a file

Everything read back — from storage, the cloud or a file — goes through
`sanitizeCustomization` (`src/themes/customize.ts`), which is covered by tests.
The theme files are never changed: they are the defaults, and "reset" just
deletes the visitor's edit.

---

## Accounts and devices

Sign-in is **Google only** (profile icon → Account panel). It needs the
`GOOGLE_CLIENT_ID` Pages variable; unset, the button is hidden and everyone is a
guest.

- **First sign-in** creates the account from this browser's modes.
- **Signing in on another browser or device** loads the account. If that
  browser already has its own modes, it asks: *Load my account's* or *Keep this
  browser's*.
- **Every browser and device signs in with Google itself.** There are no
  pairing links or codes. Each one gets its own random device key (only its
  SHA-256 is stored), up to 25 per account.
- **Saving** is automatic, 2 seconds after the last change. Text and pictures
  are saved separately, and a picture only when it changed. Other tabs and
  devices pick changes up when they come back into view.
- **Sign out** — this browser's key is deleted; its modes stay here.
- **Sign out other devices** — every other browser and every AI assistant loses
  access.
- **Delete my cloud copy** — deletes the account's data and history for good.
  This browser keeps its modes.
- **Reset everything** (Settings) — clears this browser and signs it out,
  without touching the cloud copy.

Last write wins between devices: two devices editing in the same few seconds
keep only the later save.

---

## AI control

Three ways, all needing either Google sign-in or the owner token.

### 1. Personal MCP server (signed-in visitors)

`https://vibe-mode.pages.dev/mcp` — copy it from the Account panel.

- **Claude:** Settings → Connectors → Add custom connector → paste.
- **ChatGPT:** Settings → Apps & Connectors → Create → paste, auth: OAuth.

The app registers itself (OAuth 2.1 dynamic registration), sends the visitor to
`/authorize`, where they sign in with Google and approve, then gets a token. That
token works **only at `/mcp`** — every `/api` endpoint treats it as unknown, so
an assistant cannot read or delete the account through the API or sign devices
out. "Sign out other devices" revokes it.

| Tool | Does |
| --- | --- |
| `get_my_vibe` | Their modes, playlists, preferences and what they changed — call first |
| `update_mode` | Every Customize field: words, quotes, ticker, stats, status bar, colours, atmosphere layers, icon, heading font, picture, hidden |
| `add_mode` (copy or `blank`) / `remove_mode` / `restore_mode` / `reset_mode` / `move_mode` | Add, delete, bring back, reset, reorder modes |
| `add_playlist` / `update_playlist` | Create (save), rename, relink, remove, restore playlists |
| `play_now` | Play any playlist, video or song **in demo mode** — nothing saved |
| `set_preferences` | Motion, ambient, clock, readouts, quotes |
| `my_listening` | The person's own listening history: top songs/modes/playlists, minutes per day, listening hours (UTC), pauses, skips, skipped songs, stalls, offline, errors |
| `player_status` / `control_player` | What's playing and the playlist's track titles; play, pause, next, previous, play_track, seek, retry, mute, unmute, set_volume, shuffle, repeat, sleep, switch_mode, select_playlist, stop_demo |

**Demo mode** (`demo` in `PlayerProvider`): a source played instead of the
selected playlist, kept only in that tab's memory — never in storage or the
cloud — so it can't change a saved playlist. It comes from `play_now` or the
**Try** button in Customize; the player shows *Demo* with **Save** (adds it as
an own playlist in the mode) and **Stop**. Picking any playlist or mode ends it.
There is no server-side YouTube search: for a song by name, the assistant finds
the link with its own web search (the tool description tells it to).

Edits go through `server/vibe.ts`, which mirrors the Customize panel's rules;
the browser still sanitises whatever it loads.

### 2. Let AI control this tab (signed-in visitors)

A switch in the Account panel, **per tab and off by default**. While on, the tab
polls `/api/remote` every 4 s: it reports what is playing and runs commands the
assistant queued. Every poll is a billed request, so it is opt-in, and it
switches itself off if the key is signed out elsewhere.

### 3. Owner link (site defaults)

`https://vibe-mode.pages.dev/mcp/<MCP_ADMIN_TOKEN>` gives an assistant
`list_site_defaults`, `set_site_default` and `delete_site_default` — the
`defaults` table, for every visitor. `MCP_ADMIN_TOKEN` is a Pages **secret**,
32+ characters, compared in constant time. Unset = no owner link. Only the owner
token works in the path; a visitor always connects through `/mcp` with OAuth.

---

## What is collected

**Guests: nothing.** No visit, no listening, no error counts, no id.

**Signed in**, each tab sends, with its device key (in the body):

| Report | When | Stored |
| --- | --- | --- |
| `/api/visit` | once per tab | +1 to a daily bucket (browser, OS, device, country) |
| `/api/listen` | every 60 s while playing, and on pause | that tab's "now playing" row; minutes per mode/playlist/song, site-wide and per account |
| `/api/session` | when the tab is hidden or closed | time open / on screen / listening, features used, page load time and LCP — linked to the account |

Every report without a known signed-in key is dropped **before anything is
written**. Never stored: IP address, the User-Agent string, the visitor's own
text (own mode or playlist names are sent as "own mode"/"own playlist"), error
messages (only the error kind and bundle). Visits are kept 90 days; listening
history until the visitor deletes their cloud copy.

`public/privacy.html` (served at `/privacy`) and the Settings → *Your data* note
say the same. Keep all three true when adding anything.

---

## The admin page

`/admin` — a separate page (`admin.html` → `src/admin/`) over the read-only
`functions/api/admin.ts`. Two ways in, either kept in sessionStorage:

- **Continue with Google** with an account whose verified email is in the
  `ADMIN_EMAILS` Pages variable (comma-separated). Needs `GOOGLE_CLIENT_ID`.
- **The owner key** — `MCP_ADMIN_TOKEN`, typed in.

Neither set up → the API answers 503 with a sentence saying so.

It shows, from signed-in visitors only: totals, who is playing now, AI-controlled
tabs, visits by day/browser/OS/device/country, listening minutes by mode,
playlist and song, features used and problems (errors, failed saves), page
speed, the site defaults, and every account with its full history, devices,
pictures and listening. It changes nothing. A strict CSP keeps it free of
third-party scripts except Google's sign-in.

---

## Keeping Cloudflare costs down

The free tier is 100,000 requests and 100,000 D1 writes per day.

- **Guests cost one Function call per page load** (`/api/config`) and nothing
  else. Pictures are static files and never hit a Function.
- `public/_routes.json` sends only `/api/*`, `/mcp`, `/mcp/*` and
  `/backgrounds/*.mp4` to Functions. Don't widen it.
- Saves are debounced (2 s) and throttled (1 per second per account). A picture
  is sent only when it changed.
- Usage reports come from signed-in tabs only. A listening tab costs 1 request
  and up to 3 writes a minute, so about 30 tabs playing all day use the free
  writes.
- AI tab control is off by default and stops on a revoked key.
- Open endpoints are rate-limited per IP in memory (`overLimit` in
  `server/lib.ts`; the IP is never stored). Swap it for a WAF rule once the
  site has its own domain.
- The service worker never caches `/api/*`, so caching can't hide a deploy or
  serve stale data.

---

## How to add a new mode

**One new file and one line.** The picker, number key, `?mode=` URL, SEO title,
playlists and colours all follow.

**1. Create `src/themes/hostel.ts`:**

```ts
import { BedDouble } from 'lucide-react';
import type { VibeTheme } from '@/types/theme';
import { playlistsFor } from '@/music/playlists';

export const hostel: VibeTheme = {
  id: 'hostel',
  name: 'Hostel Wala',
  shortName: 'Hostel',
  description: 'Mess ka khana, 2am maggi, roommate ka alarm.',
  icon: BedDouble,
  aliases: ['pg'],
  colors: {
    primary: '#f97316', secondary: '#a3e635', accent: '#22d3ee',
    background: '#0b0a08', backgroundAlt: '#1d1712', surface: '#15120e',
    text: '#f6f2ea', muted: '#a49b8d', border: '#2b241c', glow: '#f97316',
  },
  background: {
    type: 'gradient',
    gradient: 'linear-gradient(170deg, #1a1410 0%, #0b0a08 60%)',
  },
  hero: { kicker: 'ROOM 214 · LIGHTS OUT 11PM' },
  playlists: playlistsFor('hostel'),
  quotes: ['Maggi bana?', 'Warden aa raha hai.'],
  // Optional: stats, hud, ticker, effects, seo.
};
```

`src/types/theme.ts` is the contract — its comments explain every field.

**2. Add it to `THEMES` in `src/themes/index.ts`.** Order = picker order and
number keys 1–9.

**3. (Optional) a picture** — put the file in `public/backgrounds/`, deploy, add
`('image', 'hostel', '/backgrounds/hostel.avif')` to `defaults`.

**4. Playlists** — describe them in `src/music/playlists.ts` under `hostel:`
(no IDs), then add `('playlist', '<playlist id>', '<YouTube link>')` rows.

---

## Architecture

Preact 11 behind the React API (`preact/compat`), TypeScript, Vite, Tailwind v4
(CSS-first, no config file), Motion, Lucide icons, the YouTube IFrame API, and
Cloudflare Pages Functions + D1. No router, no state library, no UI kit.

```
src/
├── main.tsx, App.tsx        entry; ErrorBoundary > Vibe > Toast > Sync > Player > AppShell
├── types/theme.ts           the VibeTheme contract — read first
├── themes/                  one data file per mode; index.ts registry;
│                            customize.ts (visitor edits + sanitiser), defaults.ts (D1 rows),
│                            backgrounds.ts, limits.ts (shared with the server)
├── music/                   playlists.ts (no IDs), resolve.ts, youtube.ts
├── sync/                    sync.ts (device key, fingerprints), api.ts (calls), google.ts
├── state/                   Vibe (theme, prefs, URL, storage), Sync (Google, cloud save),
│                            Player (YouTube), Toast — each a *-context.ts + *Provider.tsx
├── hooks/                   tab-synced localStorage, media queries, clock, keys, install…
├── components/
│   ├── AppShell.tsx         one non-scrolling h-dvh screen + shortcuts
│   ├── Analytics.tsx        signed-in usage reports
│   ├── RemoteControl.tsx    "Let AI control this tab"
│   ├── screens/ theme/ hero/ effects/ player/ layout/ ui/ account/
│   └── panels/              Settings, Shortcuts, Account, Customize (lazy)
├── utils/                   storage (guarded reads), analytics, backup, url, format
├── styles/index.css         theme tokens → Tailwind, vm-* keyframes
├── admin/                   /admin page (own CSS)
└── authorize/               /authorize — OAuth approval for AI apps

functions/                   Pages Functions — see Server API
server/                      shared server code + tests (outside functions/ so Pages doesn't route it)
migrations/                  D1 schema, 0001–0013
public/                      static files: backgrounds, sw.js, _headers, _routes.json,
                             _redirects, oauth metadata, privacy.html, robots.txt, llms.txt
```

**Theming** — `VibeProvider` writes the active theme's `--c-*` / `--f-*`
variables on `<html>`; Tailwind maps them to `bg-surface`, `text-ink`… so the
whole UI recolours without re-rendering. The base colour token is `canvas`
(`text-base` is Tailwind's font size).

**Hard rules** (enforced by types and tests, not style):

1. No YouTube IDs in source — they come from D1.
2. No image paths in source — they come from D1.
3. One non-scrolling screen at every viewport; content that doesn't fit is
   dropped (`vm-hide-short`), not scrolled. (`/admin` scrolls; it is a
   separate page.)
4. The player is music-only: the iframe stays painted but covered and tiny.

More detail for contributors is in `CLAUDE.md`.

---

## Server API

All under `functions/`. Every answer is JSON with `Cache-Control: no-store`.
"Key" = `Authorization: Bearer <device key>`.

| Endpoint | Who | Does |
| --- | --- | --- |
| `GET /api/config` | anyone | Site defaults (playlists, images, posters) |
| `GET /api/google` | anyone | `{ clientId, account }` |
| `POST /api/google` | Google ID token | Sign in: creates or opens the account, returns a device key |
| `GET/PUT/DELETE /api/profile` | key | Load / save / delete the cloud copy |
| `PUT/DELETE /api/uploads/:mode` | key | One uploaded picture |
| `DELETE /api/keys` | key | Sign out every other device and assistant |
| `DELETE /api/keys?self` | key | Sign out this browser |
| `POST /api/remote` | key | AI tab control poll |
| `POST /api/visit`, `/api/listen`, `/api/session` | key in body | Usage reports (dropped without a signed-in key) |
| `GET /api/admin` | owner token or admin Google token | Admin overview; `?user=<id>` for one account |
| `POST /api/oauth/register` | anyone (rate-limited) | OAuth client registration |
| `GET /api/oauth/client` | anyone | App name + check for `/authorize` |
| `POST /api/oauth/authorize` | Google ID token | One-time code (PKCE S256) |
| `POST /api/oauth/token` | code + verifier | Assistant token (`scope = 'mcp'`) |
| `POST /mcp` | assistant token | Visitor MCP tools |
| `POST /mcp/<MCP_ADMIN_TOKEN>` | owner | Site-default MCP tools |
| `GET /backgrounds/*.mp4` | anyone | Byte ranges for Safari video |

---

## Database tables

D1 database `vibe-mode`, bound as `DB`. Schema in `migrations/`.

| Table | Holds |
| --- | --- |
| `defaults` | Site playlists, images, posters |
| `profiles` | One per Google account: saved data (JSON), version, created |
| `google_accounts` | Google `sub`, email, name, picture → profile |
| `device_keys` | SHA-256 of each device/assistant key → profile; `scope = 'mcp'` for assistants |
| `uploads` | Uploaded pictures per profile and mode |
| `remote_state`, `remote_commands` | AI tab control |
| `oauth_clients`, `oauth_codes` | OAuth registrations and one-time codes |
| `visits` | Daily counts per browser/OS/device/country |
| `listeners` | One "now playing" row per tab, swept after 10 min |
| `listen_daily` | Listening minutes per day, mode, playlist, song (kept 400 days) |
| `profile_listens` | The same, per account |
| `sessions` | One row per tab visit, linked to its account, kept 90 days |
| `events_daily` | Feature-use counts per day (kept 400 days) |

---

## Deploying

Cloudflare Pages project `vibe-mode` (`vibe-mode.pages.dev`), config in
`wrangler.jsonc`.

```bash
npx wrangler login       # once
npm run db:migrate       # FIRST, whenever migrations/ has a new file
npm run deploy
```

**Migrate before deploying** code that needs the new schema.

| Pages setting | Kind | Needed for |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | variable | Google sign-in (and everything signed-in) |
| `ADMIN_EMAILS` | variable | `/admin` via Google |
| `MCP_ADMIN_TOKEN` | secret, 32+ chars | Owner MCP link and `/admin` via key |

Builds need no environment variables. There is no `404.html`, so unknown paths
get `index.html` and `?mode=` links survive a refresh. `public/sw.js` makes the
site installable and repeat visits instant (production only); bump its
`VERSION` to drop old caches.

---

## Keyboard shortcuts and links

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` / `→` | Previous / next track |
| `M` | Mute |
| `1`–`9` | Jump to that mode |
| `Ctrl` / `⌘` + `K` | Mode picker |
| `C` | Customize |
| `?` | Shortcut help |
| `Esc` | Close the open panel |

Shortcuts yield to focused controls and never fire while typing.

The address bar always says where you are, and any link opens straight into it:
`/?mode=metro`, `/?mode=cab-wala&playlist=cab-rain`. Aliases work
(`?mode=train`, `?mode=fm`, `?mode=clg`); unknown values fall back to the
landing screen.

---

## Robots and AI crawlers

- `public/robots.txt` allows every crawler, AI crawlers named explicitly
  (GPTBot, ClaudeBot, Google-Extended, PerplexityBot…). Only `/api/`, `/admin`
  and `/authorize` are excluded — they aren't pages.
- `public/llms.txt` tells AI tools what the site is, every mode and playlist id
  for direct links, and how to connect the MCP server and which tools it has.

`robots.txt` only allows *reading*. An AI controls the site through the MCP
server, which needs the visitor's Google sign-in.

---

## YouTube, accessibility and performance

- Playback uses the official YouTube IFrame Player API — nothing is downloaded or
  proxied. The iframe stays painted under the cover art, thumbnail-sized, so
  YouTube streams its smallest video and spends bandwidth on audio.
- Nothing autoplays before the first press. Broken tracks are skipped (up to
  three in a row), and every failure is worded like a human.
- Sleep timer in Settings: 15, 30, 60 or 90 minutes.
- Panels are native `<dialog>`s: the browser handles focus, Escape and Back.
- `prefers-reduced-motion` and a Settings switch both turn motion off;
  animations pause when the tab is hidden and use only `transform`/`opacity`.
- Touch targets grow to 44 px on touch screens.
- About 70 kB of JS gzipped on first load; Customize is its own chunk.
