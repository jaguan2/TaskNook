# TaskNook repository guidance

Guidance for AI assistants (and humans) working in the TaskNook codebase.

## What this is

TaskNook is a cozy, full-stack task tracker with a *Virtual Cottage*–inspired UI.
A React single-page app talks to a Flask REST API over `/api`. Everything runs
locally — **the database is SQLite (a local file), with no cloud/AWS dependency.**

## Architecture at a glance

```
TaskNook/
├── backend/              # Flask REST API (Python)
│   ├── app.py            # App factory, shared policies, seeding, static serving
│   ├── request_validation.py # Shared JSON/scalar request validators
│   ├── routes/           # Blueprint package
│   │   ├── auth.py       # Registration, login, logout and session lookup
│   │   ├── tasks.py      # Task CRUD, groups, ordering and archiving
│   │   ├── calendar.py   # Calendar events
│   │   ├── sessions.py   # Focus history and productivity summaries
│   │   ├── social.py     # Friends, visits and visit access
│   │   ├── chat.py       # Threads, messages and unread state
│   │   └── room_profile.py # Room/profile routes + JSON validation
│   ├── models.py         # SQLAlchemy models + db instance
│   ├── schema.py         # Startup migration/backup lifecycle (init_schema)
│   ├── migrations/       # Alembic history — SOURCE OF TRUTH for the schema
│   ├── tests/            # pytest (schema lifecycle guarantees)
│   └── requirements.txt
├── frontend/             # React + Vite SPA
│   └── src/
│       ├── main.jsx      # Entry; <ErrorBoundary><StoreProvider><TimerProvider><App/>
│       ├── App.jsx       # Shell: cottage scene, dock, drawers, HUD cards
│       ├── store.jsx     # Account/task/home orchestration and domain-context composition
│       ├── storeContexts.jsx # Stable domain contexts + narrow consumer hooks
│       ├── timer.jsx     # The focus timer, in its OWN provider (see below) —
│       │                 #   its 1Hz tick must not re-render the whole app
│       ├── hooks/        # Weather, music, chat and other focused state controllers/tests
│       ├── services/     # Browser/external-system boundaries + colocated tests
│       │   ├── api.js        # fetch wrapper; token in guarded storage
│       │   ├── storage.js    # THE localStorage gateway (never call it directly)
│       │   ├── audio.js      # procedural rain/snow/storm via Web Audio API
│       │   └── desktop.js    # optional pywebview desktop bridge
│       ├── lib/          # Pure domain rules, parsing, geometry and catalog data
│       │   ├── algorithms.js # task-ordering strategies (pure functions)
│       │   ├── weather.js    # Open-Meteo: geolocation/geocoding + current conditions
│       │   ├── musicLink.js  # resolves a pasted link to a YouTube/Spotify station
│       │   ├── youtube.js    # YouTube URL/ID parsing (pure)
│       │   ├── spotify.js    # Spotify URL parsing (pure)
│       │   ├── room.js       # freeform decoration model: catalog, zones, presets
│       │   ├── isoCatalog.js # isometric environments, item metadata + pet vocabulary
│       │   ├── isoRoom.js    # placement, validation + public room/catalog facade
│       │   ├── isoFloorPlan.js # floor masks, walls, partitions and arches
│       │   ├── isoFootprints.js # facing dimensions, overlap and editor occupancy
│       │   ├── isoSceneOrder.js # painter depth and item/partition ordering
│       │   ├── isoPresets.js # ready-made isometric room data
│       │   ├── profile.js    # who you are + how your resident is drawn (pure)
│       │   ├── chat.js       # what a bot says back, and when (pure)
│       │   └── iso.js        # isometric projection math (Sims-style room seed)
│       └── components/   # Cottage/IsoRoom scene engines; RoomItems/IsoItems
│                         #   sprite registries; IsoFloorSurface, IsoRoomPreviews,
│                         #   IsoItemPrimitives and themed sprite-family modules;
│                         #   HudFocusCard (top-left timer/
│                         #   stopwatch), HudTasks (top-right to-do), TopBar
│                         #   (bottom-right clock/toggles cluster — the name
│                         #   is historical), Dock, Drawer, *Panel.jsx,
│                         #   ChatThread (one open conversation),
│                         #   WeatherOverlay, RoomTintPicker
└── docs/preview.png      # README screenshot
```

### Data flow

`component → domain store hook/action → services/api.js → Flask /api → SQLAlchemy → SQLite`

Write actions apply their committed API payload locally, then refresh only the
resources that operation can have changed. A failed follow-up read must not
turn a successful write into a failure or invite a duplicate retry. State lives
in focused controllers composed by `store.jsx` (`useWeatherController`,
`useMusicLibrary`, `useChatController` and the existing room/profile hooks),
while consumers subscribe through narrow hooks from
`storeContexts.jsx`; components are mostly presentational. Compatibility
`useStore()` exists for tests and gradual migrations, not new production
consumers. `refreshAll()` remains the
bootstrap/reconciliation read for tasks, stats, friends, session days and events;
task writes use the narrower `refreshTasks()` path.

`refreshAll()` awaits `listTasks()` **before** the other four, deliberately:
GET `/api/tasks` is what lazily resets daily routines, so a `stats` call racing
alongside it could be answered from pre-reset rows — one wrong completion
number on the first refresh of each new day. Don't fold it back into the
`Promise.all`.

## Running it

Two processes in dev. **No database setup needed** — SQLite + demo data are
created automatically on first backend launch.

```bash
# Backend  → http://localhost:5000   (Flask REST API)
cd backend && pip install -r requirements.txt && python app.py

# Frontend → http://localhost:5173   (Vite dev server, proxies /api → :5000)
cd frontend && npm install && npm run dev
```

Single-port / production-style: `cd frontend && npm run build` (emits
`frontend/dist`), then `python backend/app.py` serves the built SPA at `:5000`.

**Desktop app**: `desktop.py` (repo root) boots the same Flask app on a local
port via `waitress` and opens it in a native window with `pywebview` (WebView2
on Windows). Requires `frontend/dist` to exist + `pip install -r
requirements-desktop.txt`. Pinned packaging tools live in
`requirements-desktop-build.txt`. On Windows the shipping artefact is
**`TaskNook.exe` in GitHub Releases** — a one-file, no-console PyInstaller bundle.
As of 2026-11-18, the owner has moved distribution from committed binaries to
automated Release assets. Root `TaskNook.exe` and `desktop-update.json` are ignored
local outputs. Never force-add them or rewrite historical commits to remove old
builds. `build-exe.bat` builds the frontend, installs pinned build requirements,
and uses `scripts/desktop_package.py` to package with
`--onefile --windowed --distpath . --workpath build`.
Runtime changes still require a fresh local build and frozen self-test when
implemented by an agent. CI builds source on PRs and main pushes; only successful
main runs publish the verified EXE and matching manifest to a new Release after
all checks pass. Do not manually publish or push as part of routine coding.
`TaskNook.command` remains the
macOS/Linux one-click launcher (build + install + launch from source).
`desktop.py` is frozen-aware (`sys._MEIPASS`, writable-DB fallback under
`%LOCALAPPDATA%\TaskNook\`). `backend/` and `frontend/dist` are bundled as
loose `--add-data` (not analyzed as source), so **nothing the backend imports
is discoverable by PyInstaller's analyzer** — every one of its third-party
imports needs an explicit flag in `scripts/desktop_package.py`, and forgetting one only
fails at runtime *in the exe* (silently, since `--windowed` has no console).
Currently required, each learned from an actual frozen-build failure:
`--hidden-import flask_sqlalchemy`,
`--hidden-import flask_migrate`, `--collect-all alembic` (Alembic loads
`env.py` and the `versions/*.py` migrations *dynamically*, so the analyzer
can't see them), and `--hidden-import logging.config` (a stdlib submodule
`migrations/env.py` imports and PyInstaller otherwise omits). If you add a
backend dependency, add its flag there **and** re-run the frozen self-test:
`set TASKNOOK_SELFTEST=1 && TaskNook.exe` → exit code 0.
The backend is bundled **file-by-file, never as a whole folder** — an
`--add-data "backend;backend"` would publish your local `tasknook.db` and its
backups inside the distributed binary.
Web mode is unchanged and needs neither `pywebview` nor `waitress`.
`desktop.py` also exposes a `DesktopApi` (pywebview `js_api`) for the
frontend's Always On Top toggle — see Widget Mode / Always On Top under
"Focus timer" below for the full frontend↔desktop contract. **That bridge may
only have its intended callable methods as public attributes.** pywebview
recursively walks every public object while generating `window.pywebview.api`;
storing its native `Window` as public `api.window` made launch traverse the
entire circular WinForms/WebView2 accessibility and COM graph, producing
recursion/cross-thread errors and sometimes a permanently "Not Responding"
window. Keep native state private (`_window`, `_attach_window`) and update the
bridge-surface regression test if an intentional JS method is added.

**Single instance**: `desktop.py`'s `claim_single_instance()` takes an
OS-level lock on `%LOCALAPPDATA%\TaskNook\tasknook.lock` **before importing
`app`** (that import is what runs the migrations) — keep that ordering. A
second launch exits 0 with a "already running" notice. Two instances would
otherwise migrate the same SQLite file concurrently *and* land on different
ports — and since `localStorage` is scoped by origin (host **and** port), the
second window would silently have its own settings and token. This isn't
theoretical: the one-file exe takes seconds to unpack, which is exactly when
people double-click again. The lock is held by the kernel, so it's released
even on a crash — never "clean up" a stale lock file. Dialogs
(`_message_box`) only appear in the **frozen** build; from source you have a
console, and a modal would block scripts and tests.

**Desktop persistence (two easy-to-reintroduce bugs, both fixed in `desktop.py`):**
1. `pywebview`'s `webview.start()` defaults to `private_mode=True` (incognito-style —
   wipes `localStorage` on close). Must pass `private_mode=False` and an explicit
   `storage_path` (under `APP_DATA_DIR`, i.e. `%LOCALAPPDATA%\TaskNook\webview`) or
   nothing persists across launches — not the token, not any preference.
2. `localStorage` is scoped by **origin** (host *and* port). The server used to bind
   to a random free port every launch (`find_free_port()`), so even with storage
   fixed, every relaunch was a "new origin" and couldn't see its own previous data.
   `desktop.py` now binds a stable `DEFAULT_PORT = 39217` (falling back to a random
   port only if that one's taken). Verified by checking the `Token` table doesn't
   grow across a close+relaunch cycle — if it does, one of these two regressed.

There's no login screen — TaskNook is a single-user local app, so on first
launch the frontend silently signs into (or creates) one fixed local account
(`store.jsx`'s `LOCAL_ACCOUNT`, username `you`). Seeded demo users `luna` /
`kai` / `sora` / `mochi` (password `lofi123`) still exist purely to populate
the Friends panel with someone to compare productivity against — the local
account is auto-friended with them on creation, same as the old sign-up flow.

### Useful env vars (backend)

- `FLASK_DEBUG=0` — disable debug mode (default on for dev)
- `PORT=5000` — change the API port
- `TASKNOOK_DB=/path/to.db` — override the SQLite file location (used by the
  packaged desktop app to keep data in a user-writable dir)

## Classic cottage and saved outfits

The 2D catalog lives in `lib/room.js` and `components/RoomItems.jsx`. It has
36 decorations and seven presets, including Cozy lounge. The fixed study desk
uses an open laptop. `COTTAGE_FRAME` owns the wider room's render/clip bounds
and reachable placement area; fit the frame so both furniture zones stay
visible. `COTTAGE_DESK` supplies drawing geometry and preset clearance checks.
Cozy lounge places the larger sofa in its own bay beside the study, with the
coffee table centered in front. The larger rear-view study chair faces the
desk; Classic study also includes that chair. Authored presets must keep
drawer faces/opening space clear and leave room to use and reach furniture.
`room.test.js` guards drawer access, study-chair clearance/size and the lounge
table's alignment/reach; visual checks must also judge proportions and paths.
`Cottage.jsx` keeps
selection and dragging local; `CottageItemControls.jsx` provides grid nudges,
copy and two-tap removal. Arrow keys move the selection; Shift moves five grid
steps. Text inputs use the shared typing-target guard. Copy preserves tint,
uses a fresh ID, stays in bounds and refuses fixed singletons or the item cap.
All writes use existing store room actions and persistence.

Profile Looks combines ten authored starts with up to twelve device outfits.
`lib/savedLooks.js` validates complete named snapshots; `useSavedLooks` lives
inside the store and writes `tasknook.characterLooks` through the storage
gateway, outside React updaters. Storage failures keep the draft and report a
toast. Saving an existing name updates its snapshot; applying preserves the
current skin tone. `SavedCharacterLooks.jsx` owns only its draft and two-tap
delete state. Focused controls stay below the sticky character preview.

Task creates, edits and deletions retain their committed API result when the
following list refresh fails. Timer logging distinguishes a saved session
from a failed stats refresh too. Preserve that feedback boundary: a read
failure must never tell the user to repeat an already successful write.

## Saved room designs

Room → Designs is a SQLite-backed library of up to twenty named layouts (names
up to forty characters). `User.room_designs` stores versioned snapshots separately
from `room_config`; `routes/room_designs.py` provides authenticated list/create,
rename/update and delete endpoints under `/api/room/designs`. Existing installs
receive the nullable field through Alembic, with the normal startup backup.

`lib/roomDesigns.js` captures the selected classic or isometric view, including
furniture finishes, sizes and room settings. Loading prepares the entire layout
before opening a Decorate draft; room Save commits it and Cancel restores the
previous room and view. Iso loads form one undo step. Current residents and pets
keep their identity, appearance and growth; archived actor positions are only
anchors. Removed actors never return, and a load that cannot safely accommodate
the current actors is refused without changing the room.

`useRoomDesigns` owns serialized library writes and applies each committed API
response directly. Library saves do not commit the active room draft. Held items
must be placed or cancelled first. `SavedRoomDesigns` owns names and confirmation
controls, with only one on-demand preview mounted at a time. Overwrite, deletion
and loading over a changed draft require a second click. Failed writes retain
the library and entered name for retry.

## Fixed common places

`lib/commonRooms.js` defines authored common places with fixed props and
explicit seat slots. Common Cottage uses two floor heights; Willow Pond uses
a lawn plus raised stone terrace, pond bench and picnic cluster.
Grand Library adds a 30×20 book hall, arched windows, three candle chandeliers and a
40-pixel reading gallery. `CommonLibraryScene.jsx` owns that architecture.
`CommonRoom.jsx` owns shared props, people, lights and seat interaction;
`CommonGardenScene.jsx` owns Willow Pond's outdoor surface/path/pergola while
the cottage architecture remains isolated from it. All three reuse catalog and
character sprites separately from the editable home.
Enter from Friends; `store.jsx` owns a render-only `commonRoom` session with
the place's simulated neighbours and the user's selected seat. `activePlace` is
home/friend/common; `leaveVisit` returns home from either kind of destination.
Friends shows each present neighbour by name before entry, and the scene paints
the same labels plus `You` in a final overlay above furniture. `lib/commonPresence.js`
owns the pure turnover policy and `hooks/useCommonPresence.js` owns one in-memory
population per place, scheduling a single arrival or departure every 30 minutes
to 4 hours; the Friends cards and the joined session
must both use that store-owned population so the roster and visible occupants
cannot drift. Turnover reserves the user's current chair and applies at most one
change after a sleeping app resumes rather than replaying a backlog.
The cozy second art pass deliberately concentrates curtains, wall decor,
plants, desk clutter and catalog-driven light pools around edges and the open
vine-and-bulb partition; preserve that density without covering seat anchors.
Common entry cancels pending knocks and invalidates earlier friend-room
requests. It disables home visitor arrivals and RoomPanel editing. The temporary
top-centre seat hint clears after five seconds, lets you carry your character
onto a glowing open seat, and opens the keyboard/touch list when clicked. Opening
that list keeps the control visible until it closes. Seat selection changes only
the guest's seat ID, never the home API, furniture, NPC occupancy, timer or saved camera.
Keep these state boundaries and the store/common-room regression tests when
adding places. Common Cottage and Willow Pond each have six seats and normally
fluctuate around three neighbours; Grand Library has thirty-six seats and
fluctuates between eleven and twelve neighbours. Every population always leaves
a guest choice available.
Joined common places also mount a bottom-left, visit-local chat. `Enter` or `/`
opens the composer only when another form/control is not active; `Tab` toggles
the participant list only from that composer, preserving ordinary focus
navigation elsewhere. `lib/commonChat.js` owns bounded history and present-NPC
responder choice; `CommonRoomChat.jsx` owns the transient transcript, delayed
reply timers and session-local mute/deafen controls. Replies reuse `botReply`
and `replyDelayMs`, but this surface never creates a backend conversation,
awards social credit or writes storage. Exiting the place unmounts it and must
clear pending reply timers. The Chat HUD visibility setting now controls both
this room surface and Friends unread badges.
Library seating plans drive both catalog seating and its anchors; shared tables
seat people on both sides, with study pairs, round tables and sofa corners.
Four shelf ladders share their bookcases' positions and floor heights. The scene is bounded
to its viewport; a percentage-height SVG inside the scene grid once expanded
the page and made seat selection scroll the entire app. Details and remaining
art work are in `docs/COMMON_ROOMS.md`.

## Daily challenges

`lib/challenges.js` selects three prompts from nine developer-authored choices,
one each for focus, tasks and social activities. Each category changes on
adjacent LOCAL days. Replacing an unfinished prompt preserves the other slots,
avoids active duplicates and prefers unseen choices. `hooks/useChallenges.js`
keeps the bounded v2 `{version, day, daily, seen, custom}` device marker in
`tasknook.challenges` through the storage gateway. V1 migration preserves
today's original prompts and earned credit. Daily selections/progress and daily
custom progress reset on boot, actions, focus/visibility return and a slow day
check; ongoing custom progress and all custom definitions survive rollover.
Unchanged checks do not render. Personal goals (up to 12, targets 1–999) use
manual steps or explicit automatic events. The store credits successful task
creates/completions/edits, outgoing messages and accepted visits BEFORE later
reads. Incoming bots, optimistic/rejected writes and obsolete visits don't
count. `timer.jsx` credits focus starts and successfully saved session counts
and minutes; breaks/ticks never count. Keep its 1 Hz provider separate. The
lazy panel has Daily/My challenges tabs; reset/delete and replacing partial
progress use the two-tap `useArmed` control. Completions earn profile XP; there
is no missed-goal backlog. See `docs/CHALLENGES.md`.

## Profile levels

`lib/progression.js` owns the level curve (100 XP for level 2, then 150, 200,
etc.) and reward eligibility. `hooks/useProgression.js` persists the device marker
in `tasknook.progression`, outside React updaters. Saved study minutes from the
existing all-history `sessionDays` map give 1 XP/minute, including old sessions;
`LevelCard` also totals that same map into the Profile's exact lifetime study
time (hours plus remaining minutes; a running block appears after it is saved).
the stored high-water mark prevents duplicate refresh credit or stale-read
regressions. Challenge completions give 10 XP: once per daily goal per LOCAL day
or once per ongoing goal. `useChallenges` reports before/after snapshots;
claims survive undo/reset and are pruned only when a definition disappears.
Already completed snapshots do not earn retroactive bonus XP. Accepted outgoing
messages/visits give 5 XP per neighbour per day, shared between those actions;
incoming bots never count. Successful bootstrap/return/user input marks a daily
check-in (10 XP + 1 per additional consecutive day, capped at 20 XP). An idle
overnight window doesn't extend a streak. No XP work runs on the timer's 1 Hz
tick. `LevelCard.jsx` sits in Profile; levels are cosmetic and have no separate
currency or gated catalog. See `docs/LEVELS.md`.

## Desktop update notifications

`desktop_updates.py` checks the latest stable Release's `desktop-update.json` in the
background on every launch and every six hours while open, for frozen builds
only. Startup bypasses the persisted check cooldown, but retains the reminder
cooldown. It prompts at most once a day and opens the
fixed Release executable URL after consent; replacing the file is still
manual. Source launches and frozen self-tests must never check online.
`build-exe.bat` embeds `build/desktop-build.json` and then generates the public
manifest after packaging. Both are ignored local outputs and are uploaded together
as Release assets, never committed. The default channel is `main` (latest stable
Release); `TASKNOOK_UPDATE_CHANNEL=dev` uses the optional manually maintained
`desktop-dev` prerelease. CI publishes stable main builds only. Never infer a
channel from the checkout branch. Older builds following the raw repository feed
need one manual download from Releases. Until the first successful main CI run,
the new feed/download will be unavailable; existing apps still work offline.
CI verifies the fresh executable: manifest hash and size, embedded identity,
source fingerprint, bundled backend/frontend bytes and isolated frozen self-test.
The release job consumes that exact build after every CI job passes, refuses a
superseded main commit and publishes both assets to a unique per-run tag.
Only the release job receives contents-write permission; PR builds never publish.
Release frontend builds use
Node 20 (`frontend/.nvmrc` and `package.json`); a different toolchain may produce
different Vite chunks and should be rebuilt with the supported version.
`.gitattributes` also pins text working copies to LF, except the Windows
launchers. Preserve that rule: CRLF inside multiline JSX attributes can become
literal carriage returns in the emitted JavaScript and change chunk hashes.
The checkout regression covers Windows `core.autocrlf` settings and the binary
and launcher exceptions. Vite also normalizes authored module text before JSX
parsing and HTML before emission: an editor can save CRLF even when Git checkout
is LF. The production-build regression compares all emitted files from LF/CRLF
inputs without rewriting sources. The desktop fingerprint includes this Vite
configuration; keep artifact verification strict.

## Committing

**Never put `Co-Authored-By: Codex …` (or any AI attribution) in a commit
message here.** GitHub turns a co-author trailer into a repo CONTRIBUTOR, so
two such commits — both of them routine line-ending fixes — put a `Codex`
avatar in the contributors list beside the owner's. Getting it back out cost a
full `main` history rewrite (2026-08-13): every SHA changed, which made the
remote an "unrelated history" to every existing clone and broke `git pull`
until each one was reset onto it. The default Codex convention adds that
trailer; this repo overrides it. The owner writes and makes the commits —
write the message for them to paste (their style: one `- TAG: user-facing
line` per change, TAG ∈ NEW/ADJUSTED/FIXED/REMOVED/UPDATED) rather than
running `git commit` yourself.

## Conventions & key facts

- **Failure feedback**: failed API writes are never console-only — every
  catch also calls the store's `showToast(message, ms = 4000)` (one transient
  glass pill, top-centre; rendered in `App.jsx`). It auto-dismisses after
  `ms` and is also a `<button>` that closes on click — 4s suits a failure you
  just caused and are looking at, while the break nudge arrives unprompted
  and asks for 60s. Only the PILL takes pointer events; its full-width
  wrapper stays `pointer-events-none` (it spans the window and would eat
  clicks on the scene) and carries `aria-live` so each toast is announced.
  Refusals toast
  too, not just errors: hitting the item cap, or asking for a piece the drawn
  floor has no room for. A hard bootstrap
  failure sets `bootError` → App shows a retry screen instead of an empty
  cottage. A render that THROWS hits `components/ErrorBoundary.jsx`: one at
  the root in `main.jsx`, plus a second wrapping the scene in `App.jsx` with
  its own `fallback` — a room that can't draw must not take the to-do list
  and the timer with it. Without these a single throw is a blank window, and
  the packaged app is `--windowed`, so a blank window is indistinguishable
  from one that never launched.
- **localStorage goes through `services/storage.js`** (`readStored`/`writeStored`/
  `readJSON`/`writeJSON`/`removeStored`) — never `localStorage.*` directly.
  Both halves of the API throw for real reasons (QuotaExceededError when the
  profile is full; SecurityError when storage is disabled or partitioned),
  and TaskNook writes from inside effects and setters, so an unguarded throw
  lands in React's commit phase and blanks the app. Reads degrade to "nothing
  saved", writes return `false`. Error text/destructive hovers/"sure?" states use the fixed
  `danger` color, NOT `rose` (rose re-tints per theme and goes grey/tan in
  three of them). Hover-revealed row controls use `.hover-reveal`
  (index.css) — visible on touch, revealed by keyboard focus — never raw
  `opacity-0 group-hover:opacity-100`. Every delete of user data is a
  two-tap armed ✕ ("sure?") via the shared `hooks/useArmed.js` hook — tasks,
  custom stations, scene presets, friends, room clear, and the timer reset
  once a block has progress. See docs/DESIGN.md's "Chrome vocabulary" for
  the full delete/selection grammar.
- **Auth**: opaque bearer tokens (table `Token`). Client sends
  `Authorization: Bearer <token>`; `@require_auth` injects the `user` as the
  first arg to a route. Token is persisted in `localStorage` under `tasknook.token`.
  `issue_token` prunes to the newest `MAX_TOKENS_PER_USER` rows per user —
  nothing used to delete them, so the table grew by one on every boot from
  cleared storage, which is exactly what the desktop persistence check
  asserts against.
  The register/login/me endpoints are unchanged, but the frontend has no login UI —
  `store.jsx`'s bootstrap effect calls them itself against the fixed `LOCAL_ACCOUNT`
  credentials (login, falling back to register on first run) instead of a user
  typing anything in. `/api/auth/logout` still exists but nothing calls it.
  There is deliberately NO CORS on the API: every legitimate client is
  same-origin (the packaged app serves the SPA itself; the Vite dev server
  PROXIES `/api`), and a wildcard `Access-Control-Allow-Origin` would let
  any web page in any browser drive the localhost API with the well-known
  local-account credentials. Don't add flask-cors back.
- **Models**: `User`, `Task`, `FocusSession`, `Token`, `Conversation`,
  `ConversationMember`, `Message`, `CalendarEvent`, plus a `friendships` association table. `User.profile` and `User.character` are JSON blobs, not
  columns per field — same bargain as `room_config`, and the whole
  point of a profile is that questions get added later. `Task.notes` is free text and `Task.due_date` is a
  DEADLINE — which `scheduled_date` deliberately isn't: that one is where you
  put the task on the calendar, and nothing sorts or warns on it. Both go
  through `clean_date`, which replaced a bare `value[:10]` slice that let any
  ten-character string sit in a date column and then fail to compare against
  anything. Editing them is an inline expander on the to-do row (`TaskDetails`
  in `HudTasks.jsx`), not a dialog, per the VC2 north star; it saves on BLUR
  rather than per keystroke because every write refetches, and it lives at
  MODULE scope for the same reason `Row` does — an inner component would
  remount once a second while a focus block runs and wipe the half-written note. `Task.group_name` is the VC2-style to-do group header
  (nullable; a name list for still-empty groups lives client-side in
  `tasknook.taskGroups`). `Task.is_routine` marks daily routines — they reset
  to not-done **lazily in `list_tasks`** whenever their `completed_at` falls
  on a previous LOCAL day (same local-day convention as the stats). The friend graph is a **self-referential many-to-many stored
  as two directed rows** (A→B and B→A) — adding/removing a friend must touch both
  directions to stay symmetric. This is intentional; don't "simplify" to one row.
- **Visiting friends' rooms** (simulated social): `User.visit_access`
  (open/friends/invite/private, default "friends") rides `public_dict`
  into `/api/friends`; `VISIT_ACCESS_LEVELS` in app.py mirrors
  `VISIT_ACCESS` in `lib/visiting.js` — same both-languages contract as
  ISO_ENVS. `GET /api/friends/<id>/room` is friend-gated (404 otherwise)
  and returns room + character + visit access in one call; knock/private
  enforcement is deliberately CLIENT-side theater, and the endpoint's
  doc-comment is the contract that a multi-user future must move the gate
  server-side first. The seeded bots hold one access state each (luna open,
  kai friends, sora invite, mochi private — a one-shot boot backfill deals
  them to existing installs) and store NO rooms or characters:
  `lib/visiting.js` derives their homes from hand-picked presets
  (luna→Cozy study, kai→Reading room, sora→Secret garden, mochi→Corner
  café), places each owner where they belong — luna/kai/sora on the seats
  the NPC pass left empty, mochi hosting standing at her counter (both
  pinned via `seatFor` in visiting.test.js) — and derives their looks
  deterministically from the username. Synthetic owner/guest ids are unique
  PER FRIEND (the scene's wander offsets key off ids, and a reused id
  carried one room's offset into the next); a knock is owned by the STORE,
  not the panel, so closing the drawer mid-wait can't break "the bots
  always answer"; and a visit remounts the scene (`key` per room) with
  `saveView={false}`, so a visited camera never touches the saved home
  view. `resolveVisitRoom` inserts the owner and YOU as the
  guest — render-only, never persisted. IsoRoom's `personas` prop carries
  per-placement characters + name tags: tag lifts are tuned by screenshot
  (hitH is the grab region, a head too tall), and tags share the walkers'
  per-glide clock via the same `useGlide` hook (`PersonaTag`) or they
  teleport ahead of their person. **THE SEATED LIFE** (owner decision,
  2026-08-19, from the VC2 reference: "it seems like they mostly just sit
  down"): humans never wander — people are SETTLED, on a chair, a rug, or
  where you set them, and only a CARRY moves them; the pets are the room's
  motion. **You can re-seat yourself on a visit**: `resolveVisitRoom`
  returns `guestId` (null when no guest could be placed), arrival SEATS
  you (`freeSeatSpot` — being shown to a chair; the front-of-room stand is
  the no-seat fallback), and your placement (`walkId={visiting.guestId}`)
  is grabbable outside edit mode — **dragging PICKS THEM UP**: the figure
  lifts off the floor and dangles from your cursor (`held` → the
  pinched-chibi pose, see below) while a dashed diamond at the cursor's tile
  shows where it will land (amber = legal, danger = refused) and every
  free seat + soft ground BREATHES AMBER (the seat glow — choosing a spot
  is reading the room); release calls `onWalkTo` → the store's
  `moveVisitGuest`. The rule is `personaCanSit` in lib/isoRoom.js — a FREE
  seat or SOFT GROUND (explicit catalog `softSeat: true`; `seatFor` resolves a
  floor-sit with `soft: true`, shared by many, so a rug is never "taken");
  BARE floor anywhere clear of furniture just STANDS them there (owner:
  drop anywhere is fine — standing is a chosen spot, not a walk).
  Deliberately not the edit-drag rule: settling is fiction.
  **And around your OWN island.** The plumbing is generic: `walkableBy` in
  lib/isoRoom.js is the ONE rule ("may this placement be walked right now?"),
  read by both the drag handler and the grab cursor so a cursor can never
  advertise a walk the handler refuses. `editMode` lives INSIDE that rule —
  in Decorate a drag moves things, and the first cut left personas showing a
  grab cursor there (unreachable while visiting, immediate at home). Two ways
  to arm it: `walkId` (exactly one placement — a visit's guest, since your
  host's people aren't yours to move) or `walkPersonas` (every persona — at
  home they're all yours). `you` uses the profile character; generic residents
  use their default look unless a persona supplies one. `onWalkTo(id, gx, gy)`
  carries the id for that reason, matching `onMoveItem`'s signature.
  The home handler is the store's `walkIsoPersona`, and unlike a visit it
  **PERSISTS** — it moves that resident's home and the room saves: finding
  your little person still on the sofa tomorrow is what anyone expects.
  Toggling "In the room" also SEATS you on arrival (`withSelf` prefers
  `freeSeatSpot` over the free-tile spawn). `walkIsoPersona` is its OWN
  updater rather than a call through to `moveIsoItem`
  so it can refuse non-personas: this is a write that happens OUTSIDE
  Decorate and must never become a route for moving furniture there.
  The "set them on any seat" hint is one toast per DEVICE
  (`tasknook.walkHinted`), shared by both rooms — it was a ref, so it fired
  every launch. At home it waits for the one moment it's true: booted, not
  visiting, not decorating, and a persona actually placed in the room.
  **The gesture is PICK UP AND SET DOWN, not "point at a tile"** (owner
  request, 2026-08-13, with reference art: the pinched-chibi meme). Four
  things make it work, and each replaced something the marker-only version
  did:
  (1) the figure is drawn by an overlay layer (`HeldFigure`) rather than by
  `PlacedItem` — no glide, no contact shadow, no grab target, since none of
  those are true of something in your hand;
  (2) it follows the pointer IMPERATIVELY (`applyHeld` writes the transform
  straight to the DOM, and React never sets that attribute so the value
  survives re-renders) — 60Hz of React state for a ~100-node sprite is
  exactly what this layer exists to avoid, so only the diamond and its
  legality are state;
  (3) the GRAB OFFSET is kept for the dangling FIGURE — without it, grabbing
  someone by the ankles snaps their head up to the cursor — while the landing
  diamond uses the cursor itself. The old shared anchor put the diamond under
  the dangling feet, making the shadow look like the control and causing the
  actual set-down tile to trail almost a character-height below the hand;
  (4) the original is FILTERED OUT of the scene while carried, not hidden —
  which takes its name tag with it AND makes setting down instant, because
  `useGlide` starts fresh on a remount. A hidden-but-mounted sprite would
  reappear at the old tile and walk over, the opposite of carrying somebody.
  That last point is the trade-off: a walk ORDER no longer ends in a walk.
  The two are mutually exclusive — if you carried them to the spot, they're
  already there — so the stride now shows up in wandering, not in commands.
  The dangle itself is `held-dangle` (index.css) plus `hangLimb`
  (IsoItems.jsx): a 2.4s asymmetric pendulum about `center top` (the scruff of
  the neck, where the fingers are) and four limbs each hanging a few degrees
  off vertical from its own joint. Every limb rotation is on its OWN wrapper,
  never the element carrying a walk class — an animation and a transform can't
  share an element. Arm gestures stand down while held, both halves.
  There is deliberately NO hand sprite: the cursor is the hand (`grabbing`
  while carrying), and the reference's read comes from the dangle and the limp
  limbs, not from drawn fingers. The Friends panel also shows a PRESENCE line per friend
  (`npcActivity` in lib/visiting.js): a deterministic 120-minute study loop
  offset per username — a pure function of (username, clock), never
  Math.random, so the panel re-derives it on a 30s timer without statuses
  jittering. **The line itself is HOVER-REVEALED** (`FriendsPanel.jsx`'s
  `.hover-reveal`, same convention as the row's own delete control — touch
  devices have no hover, so it stays legible there): a small always-visible
  dot (`ACTIVITY_DOT`) carries the state at a glance, and the row's own
  `title` attribute mirrors the text for a native tooltip fallback. There is
  deliberately no opt-in "share my session" setting gating this — every
  "friend" here is a simulated bot row in your own local SQLite file, not
  another person's live session, so it's purely a decluttering choice, not a
  privacy one. The row's NUMBERS are simulated too (`npcDailyStats`, same
  file): the API's seeded rows never change, so every bot showed "0m
  focused" forever beside a presence line claiming they were mid-block. It
  rolls 2–6 tasks per LOCAL day, picks how much of the list finishes (not
  always 100% — that would read as bots), and ticks focus minutes up
  through waking hours; the done-count is DERIVED from the minutes (each
  finished task costs 20–40 of them), so the two readouts can never
  disagree. The Friends panel's **Weekly study** board is owned by
  `lib/leaderboard.js`: its LOCAL week begins Sunday, the user's total comes
  from persisted `sessionDays`, and simulated neighbours replay that same
  `npcDailyStats` model for completed days plus the current partial day. Keep
  it week-to-date and do not subscribe the Friends panel to the timer's 1 Hz
  context; a running block joins the ranking after its session is saved.
  **Friendship** (`lib/friendship.js` + `tasknook.friendship`):
  a per-device bond tally per bot — points per message sent, per visit,
  per minute spent in their room (a store interval while `visiting`) — read
  as five levels shown as a rose bar on the friend row. The same lifetime
  fraction fills the small outlined heart beside an NPC's in-room name tag;
  `npcUsername` is the identity seam, so `You` and named pets never receive a
  relationship heart. Mostly cosmetic BY
  DESIGN (a reason to interact, not a grind; tangible rewards remain
  deliberately unbuilt), except that level 4+ additively widens
  the chat reply pools (`CLOSE_LINES` in lib/chat.js — bond is passed at
  reply-FIRE time, and low bond can never produce a close line; the
  asymmetry is the tweak). The tally lives client-side like the check-in
  marker — the server never hears of it. A visit is otherwise a
  read-only scene swap — drawers close on arrival, Decorate is disabled
  with a hint, the chip (and Escape, ahead of everything else) leads home —
  and `activity` still drives your character. NPC personas carry `npcUsername`:
  `useNpcActivity` gives each one its own `npcActivity` pose, including home
  drop-ins, so a friend on a break never starts typing just because you do.
  The 30s check lives on that placed sprite, updates only on a state change,
  and allocates no clock for the user's character or furniture.
  A knock is `KNOCK_WAIT_MS` of pure wait; the bots always
  answer. Your own room access is set in ProfilePanel (PUT `/api/visit-access`).
- **Chatting with friends** (simulated social, same contract as visiting):
  three tables — `Conversation` (`is_group` STORED, not inferred from the
  member count, because a group left with two people is still a group),
  `ConversationMember` (a model rather than a plain association table like
  `friendships`, because membership carries a read boundary:
  `last_read_at` plus `last_read_message_id`. Timestamp/ID comparison keeps
  later arrivals unread even when the clock gives them the same timestamp;
  counts are derived from messages, never maintained separately) and `Message`.
  Its `(conversation_id, created_at, id)` index serves reverse history scans
  and indexed latest-message seeks; cursor IDs remain scoped to their thread.
  Endpoints: GET/POST `/api/chats`, GET/POST
  `/api/chats/<id>/messages`, POST `/api/chats/<id>/read`, DELETE
  `/api/chats/<id>`. A one-to-one is **idempotent** ("message Luna" is a
  place, not an event); a group is deliberately not (two groups with the
  same people is a thing people want). Someone else's thread is a **404, not
  a 403** — it shouldn't confirm it exists.
  **THE SEAM**: `POST /messages` accepts a `senderId` naming any member, which
  is how a bot replies — `lib/chat.js` owns the words, the server just stores
  them (the same division of labour as `lib/visiting.js`). Safe only because
  every member is a row in your own SQLite file. The endpoint's doc-comment is
  the contract: **that field must go before this is served beyond localhost**,
  or a client can forge messages from anyone it shares a thread with.
  **There is deliberately NO end-to-end encryption, and adding a label saying
  otherwise would be a false claim** — both "ends" are the same local database
  and the key would sit on the same disk. E2E becomes real (and worth the key
  management) only if messages ever cross a network.
  `lib/chat.js` is the pure model: `botReply` ties replies to **`npcActivity`**
  — a bot mid-focus-block answers briefly and late ("mid-block — back in 12m",
  and the number is the SAME one the presence line shows two rows up), one on a
  break chats, an idle one natters; `replyDelayMs` makes the WAIT the feature
  the way `KNOCK_WAIT_MS` does; `groupResponders` picks at most two, and
  usually not whoever is working, because four bots answering every line is a
  machine gun. All deterministic from (username, text, clock, seed) so the
  tests can pin an exact reply at an exact instant.
  **You PICK what to say — an RPG menu, not a text box** (owner decision,
  2026-08-14). The bots' replies are canned, so a free-text field promises a
  conversation they can't have: you write something thoughtful and get a
  non-sequitur. `dialogueOptions(username, now, {theirTurn})` offers three
  lines chosen by what the bot is DOING (`MENU` per npcActivity state) and
  `replyToOption` answers the OPTION rather than the words on the button —
  the intent is already known, so nothing is inferred and the regexes can't
  read it differently. "Thanks" only appears when the last line is theirs.
  `OPTION_LABEL` is both the button text and the body posted as you, so what
  you clicked is what appears in the thread. Typed text still works through
  `botReply`; both entry points funnel into ONE `replyFor`, so they can't
  drift into telling different stories. The menu re-derives off the 30s
  timestamp tick, so a friend finishing a block mid-thread starts offering
  different things to say.
  **Bots message YOU, twice over.** `dailyCheckIn(usernames, dayKey)` is one
  unprompted hello a day — one, not one per friend, because four threads
  opening every morning is a notification pile — pure in the date, scheduled
  into waking hours (08:00–21:00) so it lands while you're there rather than
  waiting for you. The store's `deliverCheckIn` owns the only impure half
  ("has it happened?"), marked per device in `tasknook.chat.checkin` and
  claimed BEFORE the write so two overlapping ticks can't both send it; a
  failed send releases the day. And the break nudge now also arrives as a
  friend noticing (`breakNudgeLine` + `nudgeSpeaker`, which picks whoever
  ISN'T mid-block — a reminder to rest, delivered by someone deep in a focus
  block, is the one voice that shouldn't give it). That is IN ADDITION to the
  toast, deliberately: a chat message can sit unread behind a closed drawer,
  and a health nudge that's easy to miss isn't one. Both unprompted paths go
  through `botSays`, which opens the thread (idempotent) and posts as the
  friend.
  **The reply timers live in the STORE, not the panel** — same lesson as the
  knock: a reply owed by a drawer that has closed never arrives. Verified by
  driving the real app: close the drawer mid-wait and the answer still lands,
  as an unread badge. Chats are NOT part of `refreshAll` (only the Friends
  panel reads them; every task tick would otherwise pay for it), and an open
  thread keeps its messages in LOCAL state — `subscribeChat` registers the
  currently mounted thread for write notifications, including unprompted
  messages. Never retain a send-time panel callback in a reply timer: after
  closing/reopening, that callback belongs to the old thread instance.
  Transcript reads are separate from successful sends, so a failed read cannot
  cause a duplicate-send retry. Drafts clear only after a confirmed send.
  `chatSignals` also tracks pending reply names: status-only notifications never
  refetch the transcript, reopening a thread restores its wait status, and a
  successful thread deletion cancels its outstanding reply timers. Keep pending
  state out of the global context. Group creation is guarded while in flight,
  since the backend deliberately allows distinct groups with the same members.
  **`clean_id` is not `clean_int`**: ids go through the strict one, because
  `clean_int` CLAMPS into range — right for a duration, and wrong for an
  identifier, where `memberIds: [0]` came back as `1` and opened a thread with
  whoever user #1 happened to be. Caught by the chat tests; pinned by one.
- **Ordering algorithms** live in `lib/algorithms.js` as pure
  `(tasks, context) => orderedTasks` functions (the `context` arg only matters for
  `random`). Completed tasks always sink to the bottom.
  Keys: `custom` (manual drag), `shortest`, `longest`, `alternate`, `priority`, `deadline`, `random`.
  The selected key is persisted in `localStorage` (`tasknook.algo`).
  `random` needs an explicit shuffled-ID list (`store.jsx`'s `randomOrder`,
  regenerated by `shuffledIds()` every time "Random" is clicked) rather than
  sorting with `Math.random()` directly — unrelated renders and task updates
  must preserve the order until the user requests another shuffle.
- **Two time windows in `/api/stats`, don't mix them.** `tasksTotal` /
  `tasksDone` / `completion` describe the **current list** — a standing to-do
  list isn't recreated each morning — while `tasksDoneToday` and
  `focusMinutesToday` are bucketed by the LOCAL day. TaskPanel labels them
  accordingly ("List completion" over the bar, "· N today" in its sub-line); a
  heading once said "Today's completion" over lifetime counts, so a task
  finished a year ago read as today's progress and the bar never moved.
  **There is deliberately no Progress panel** (dissolved 2026-08-16, owner
  call): it mostly mirrored what the scene chip and the calendar already
  showed. Goal config + list completion live in TaskPanel now; the history
  summary lives under the calendar's month grid. `local_day_start_utc()` in
  `app.py` is how the day boundary reaches a naive-UTC `completed_at` column.
- **Focus history is SHOWN, not just collected.** `sessionDays` holds full
  per-day minutes; the calendar used to reduce it to one flat tint, so five
  minutes and five hours looked identical — months of data behind a boolean.
  It shades by `intensityOf`/`intensityScale` (`lib/stats.js`), whose scale is
  the TERTILES OF YOUR OWN non-zero days: a fixed scale would leave a
  20-minute-a-day habit on the palest step forever. The month grid IS the
  history view — under it sits the headline line (days focused / best day /
  this week / vs last week, `focusSummary`). A separate 18-week heatmap
  (`focusWeeks`) existed in the Progress panel and restated the same days the
  calendar was already shading; both are gone. `deltaPct` is `null` rather
  than 0 when last week was empty, because "up 0%" and "your first week" are
  different statements. The calendar deliberately does NOT read `useTimer` for
  live minutes — redrawing a month grid at 1Hz to warm one number is the
  wrong trade; the line updates when a block logs.
- **Calendar activity marking**: `GET /api/sessions/days` aggregates focus
  minutes per day (`{day: minutes}`), fetched into `store.jsx`'s `sessionDays`
  as part of `refreshAll()`. `CalendarPanel.jsx` unions that with days derived
  from `task.completedAt` (routed through the same local-date `toISO()` used
  elsewhere) to tint "active" days — filtering on `minutes > 0`, not on the
  key existing. `POST /api/sessions` refuses anything under a minute for the
  same reason (a zero-minute row is not a day you focused).
- **The focus journal**: `GET /api/sessions/day?day=YYYY-MM-DD` groups that
  day's sessions by `task_name` (summed, longest first) so the calendar can say
  what a day went ON, not just how long. Its own endpoint rather than folded
  into `/sessions/days`, which is fetched wholesale on every `refreshAll()` and
  paints a whole month — names are wanted one day at a time. `CalendarPanel`
  fetches it per selected day, keyed on `sessionDays[selected]` so finishing a
  block updates the breakdown without an unrelated task tick refetching it.
  A block run with **no active task sends `taskName: null`** and prints as
  "Untitled block": `timer.jsx` used to substitute the literals `"Focus"` and
  `"Stopwatch"`, which made untitled time split across two rows that looked
  like tasks you had named. Rows logged before that fix still carry them.
  **Checked tasks show up too**, as their own "Completed" list beside "Focused
  on" — but derived CLIENT-SIDE (`CalendarPanel`'s `completedOnSelected`
  filters the already-loaded `tasks` by `completedAt` routed through the same
  local-day `toISO()` the month grid's own tinting uses), not through a new
  endpoint: unlike per-session focus minutes, completed tasks are already
  sitting in the store.
- **Profile & character** (`lib/profile.js`, `ProfilePanel.jsx`, GET/PUT
  `/api/profile`): who you are (name, pronouns, MBTI, birth date → zodiac
  derived by a pure function, bio) and how your resident is DRAWN (model, skin,
  hair + colour, **a wardrobe**, expression, saved sitting style, and body width/shoulder/leg/torso sliders — `build`
  survives in storage as the width's legacy default; the body's geometry and
  slider ranges live in `lib/body.js`). Same division of labour as the
  room configuration — the backend guarantees only a bounded flat map of
  scalars, this file owns the vocabulary, so a new question or hairstyle is a
  frontend change with no migration.
  **The wardrobe is THREE SLOTS** (owner call, 2026-08-17): a TOP
  (`OUTFITS`: sweater/tee/tank/swimwear/button-up/blouse/shirt-and-tie/overalls/
  dress/turtleneck/sweater vest,
  coloured by
  `outfit`; the vest's ARMS paint in the inner colour via `sleeves: "inner"`
  — a torso-vs-arms split no other top has), a COAT over it (`COATS`:
  none/hoodie/jacket/cardigan/blazer/puffer/varsity/raincoat/robe — the varsity shares
  the vest's contrast-sleeve wiring, the raincoat drops past the hem,
  its own `coatColor` — the open fronts show the TOP through the opening,
  which is what makes two slots read as two garments), and BOTTOMS
  (`PANTS`: trousers/dress pants/jeans/joggers/cargo/wide/shorts/jorts/skirt/
  pleated skirt, coloured by `trouser`; khakis are trousers in a khaki
  colour), plus SHOES (`SHOES` + `shoeColor`: sneakers, loafers, boots,
  heels, Mary Janes, sandals — `FrontShoe`/`SideShoe` in character/body.jsx, each
  BUILT as sole + upper + hardware; the sole is a fixed light rubber tone,
  and that two-material split is what makes a 5px shoe read as modelled).
  11 tops × 9 coats (robe: the raincoat's drop plus an open front and a belt;
  blazer: tailored lapels that preserve a blouse bow or tie in the opening)
  × 11 bottoms (maxi skirt: the cone to the ankle) × 6 shoes = 6,534
  silhouette combinations before any colour — times 8 hats (trapper: ear
  flaps past the jaw, the one hat that changes the head-to-shoulder outline)
  and the SCARF slot (`SCARVES` + `scarfColor` in profile.js,
  `character/scarves.jsx` registry: wrapped/loop/long, drawn TORSO-anchored
  after the collar so a glance can't shear it off — the second accessory
  slot, and the accent-colour one) and GLASSES (`GLASSES` in profile.js,
  `character/glasses.jsx`: round/square/halfmoon — the third accessory
  slot, deliberately colour-less: frames are a fixed ink like shoe soles
  are fixed rubber. Each style draws its LENS RIMS plus one short bridge
  centred over the nose; temple arms become stray face lines at this scale
  and stay omitted. The legacy `halfmoon` key now
  draws smaller low-set circular readers because open arcs resembled a
  moustache. Drawn inside the head's gesture
  group AFTER hair and hat so a fringe can't bury the rims; nothing from
  behind. They stack with hats, unlike hair).
  **Complete starting looks** live in `lib/characterPresets.js`: fall girl/
  guy, school girl/boy, office female/male, lofi girl and cozy gamer. Each is
  a COMPLETE validated character snapshot (every `DEFAULT_CHARACTER` key),
  not a mode — applying one clears incompatible styling leftovers but always
  restores the user's CURRENT `skin`, `eyeColor`, `eyeX` and `eyeY` through
  `characterFromPreset`; those are identity, never part of an outfit. `eyeX`
  is mirrored half-spacing, so independent offsets can never make crossed
  eyes. The normal tabs then edit ordinary
  character data. Names describe starting silhouettes,
  never wardrobe restrictions. `characterPresets.test.js` pins completeness;
  the art sheet renders every preset front/seated/back, and Profile's Looks
  cards draw the real `Resident` rather than separate thumbnails.
  **Body-size templates are geometry only** (`BODY_SIZE_PRESETS` in
  `lib/body.js`): Compact/Balanced/Tall/Broad change width, shoulders, legs
  and torso together but preserve the user's model, skin and entire look.
  The four sliders remain available underneath for continuous adjustment.
  **The wardrobe is LIT by the ASSEMBLY, not per garment** (2026-08-17,
  research-backed — docs/MODELS.md §10 is the doctrine): one light (above,
  slightly in front, screen RIGHT), a cool-dark `SHADE` / warm-light `GLINT`
  overlay pair (never pure black/white — those wash out), strengths scaled
  by the garment colour's luminance (`toneFor` in lib/tint.js) so near-black
  and cream picks still model. The form crescent, lit shoulder, chin shadow
  and hem-onto-bottoms band are drawn once in character/index.jsx over
  whatever is worn; a registry entry adds only its signature marks plus
  `finish` (matte knit vs sheeny nylon), `cuffs`, `drape` (opts out of the
  hem band: dress, cardigan). Fixed anchors the tint never touches — shoe
  soles, `STITCH` denim ochre, `BRASS` buckles — are what make recolours
  read as designed. `character/palette.test.jsx` lints every garment's
  paints against the allowed set (mutation-verified), and the art sheet
  renders tops/coats in three colourways, because single-colourway review
  is how the first too-faint mark set shipped. In the panel,
  COLOUR IS A SMALL DIALOG: tapping a tile in any picker grid selects it and
  pops a compact swatch card anchored AT that tile (IconGrid's `swatchesFor`;
  owner, twice — the first cut was a full-width strip). Unselected tiles
  render in the classic DEFAULT colours and only the selected tile wears
  your pick — a wall of tiles repainting per swatch tap read as glitching.
  There are no standalone colour rows left.
  **The owner designs artwork themselves via `npm run art`**
  (frontend/scripts/art-sheet.mjs + the SHEET_DIR-gated
  artsheet.fixtures.test.jsx): renders every character piece and every full
  preset (front/seated/back) side by side
  to frontend/art-sheet/index.html (gitignored). docs/CONTRIBUTING_ART.md
  is the guide — coordinate system, registry formats, the review loop. Keep
  that doc current when a registry's shape changes. What a
  bottom does to the leg drawing lives in `PANTS_FORM` (character/body.jsx)
  — shorts end the cloth at the knee, skirts render BARE legs with the
  flare drawn by the assembly at hip level, the rest are marks (crease,
  turn-up, elastic cuff). One-slot-era saves that stored "hoodie" as the
  garment MIGRATE in `validateCharacter` (coat keeps its colour, the
  opening's colour becomes the top's — same pixels); everything else falls
  back to the classic sweater-over-plum so a pre-wardrobe save still
  validates to exactly what it drew before — the JSON blob's whole point.
  **The figure has THREE FACINGS** — front, PROFILE, back (`facing` prop;
  `away` survives as the boolean). The profile is its own drawing: nose,
  one eye, one arm, forward-bent knees, toe-forward shoes; hair carries
  `side`/`sideLength` registry slots (a generic `sideWigPath` covers new
  styles) and garments an optional `side` (without one a garment draws
  NOTHING side-on — reusing the front paints collars across a half-width
  body). The wander engine picks facing from the SCREEN direction of each
  glide — horizontal-dominant shows the profile, which in a 2:1 room is
  every single-axis walk — and the cat/dog take the same `facing` prop
  (their trot IS the profile; front/back are their own compact drawings).
  The profile stage spins through front → profile → back → mirrored
  profile; dragging the FIGURE spins, dragging the floor PANS (the iso
  room's own grammar), wheel zooms, double-click recenters.
  **THE RULE FOR ADDING A GARMENT: it earns a slot only if it changes the
  OUTLINE or the TWO-TONE SPLIT.** The figure is 57px; a recoloured tee and a
  recoloured sweater are the same sprite, so options that differ only in name
  are catalogue padding you cannot see. The nine shipped ones each clear it —
  a hood, a flared hem, bare forearms (`sleeves: "short"`, which the arm reads
  directly), an open jacket front vs a cardigan's V, dungaree straps, a
  turtleneck's swallowed neck, a puffer's quilted bulk. Every garment draws
  OVER the unchanged torso path, so a new one can't break the silhouette
  rules the body already satisfies. **The same rule governs HAIR** (19
  styles): rendering the set side by side is what showed `buzz` and `short`
  were one silhouette wearing two names — that's the bar. **Hair carries a
  TEXTURE PASS** (2026-08-17, Roblox-UGC/stylized-hair research — doctrine
  in hair.jsx's header): every carved wig gets shadow wedges tucked into
  its hem notches, 2–3 unequal tapered flow lines that stop short of every
  edge, and a NOTCHED crown light band instead of a blob sheen (the
  assembly's generic sheen ellipse is gone — stacked on the band it read
  as a smudge); coil styles use C-arc curl marks instead of straight lines,
  and gathered styles (bun, ponytails) stay matte with tension lines. Buns
  and ponies also carry real `back` views now — the default dome erased
  them on a resident walking away.
  **The character's artwork lives in `components/character/`** — split out of
  IsoItems.jsx (which keeps the furniture) because the character is the
  fastest-growing artwork in the app. The package follows the drawing's real
  seams: `body.jsx` (legs, face, palette, the held-pose helper), `hair.jsx`
  and `garments.jsx` (REGISTRIES — see below), `index.jsx` (Resident/You
  assembly, poses, animation gates). lib/body.js stays the geometry, and
  lib/profile.js stays the vocabulary.
  **A style is ONE registry entry, not switch cases.** `HAIR_REGISTRY`: an
  entry may provide `behind` (crown volume, rides head turns), `length`
  (past the jaw, behind the body, must clear the SHOULDER) and `front` (the
  hairline; nothing past the eye line — omit it for the default cap).
  `GARMENT_REGISTRY`: `draw` (over the torso; a `shell(scale)` ctx helper
  gives outer layers their proud outline + hem under-shadow) and `collar`
  (rendered AFTER the body's neck — the one spot `draw` can't reach, and how
  the turtleneck exists). `HAT_REGISTRY` (`character/hats.jsx`, catalog
  `HATS` in profile.js) is the first ACCESSORY slot: a hat normally REPLACES the
  crown hair layers (front + behind + sheen) — drawn over the full dome it
  reads as a balloon on a wig — while LENGTH keeps falling from under the
  rim, which is what makes it read as worn over a hairstyle. Headphones are
  the declared exception (`coversHair: false`): their band/cups draw over the
  intact hairstyle instead of erasing it. The Profile
  panel's hair and hat pickers render REAL worn previews (`HairIcon`/
  `HatIcon` — the style's actual layers on a head, in the user's colours),
  so the icon can never drift from the artwork; the character preview above
  them uses a FIXED frame with a drawn floor, never a fitted bounding box —
  auto-fit re-zoomed every body to the same apparent size, which made the
  width/height sliders look dead. Hairstyle accuracy is research-backed:
  each cut's front-view signatures live as comments on its registry entry
  (two block = brow-grazing fringe over BARE sides; wolf = tall jagged
  crown; buzz = a hairline band, not a crescent — a crescent reads as
  balding). The framework applies the shared physics —
  `HAIR_LIFT` (masses ride 1.2px off the skull, with a brow shadow: hair on
  the skull's own radius is a decal), `OUTER_BULK` (worn layers are bigger
  than the body, sleeves thicken via `outer: true`) — so a new entry gets
  the 3D read for free. `IsoItems.test.jsx` pins registry keys against the
  profile catalog BOTH ways, and renders every style × both models with
  distinct markup — a picker key with no artwork is a failing test, not a
  silent default cap. Two traps, both hit:
  `tinted()` (now `lib/tint.js`, shared with the furniture) returns `{fill}`
  and NOT `color`, so `currentColor` inside a garment silently resolves to
  inherited cream — pass the outfit style in; and a garment whose panel is
  the OUTFIT colour vanishes into the torso it sits on (the dungarees' bib
  had to become the inner colour to read at all). Judge new entries on a
  contact sheet of the whole set, never one at a time.
  The character drives the `resident` sprite
  in the iso room; a placement's own `tint` still overrides the profile outfit,
  so one differently-dressed resident stays possible. Birth dates are parsed
  from LOCAL parts, never `new Date(str)` — that reads a bare date as UTC and
  hands anyone west of Greenwich the previous day, and therefore the wrong star
  sign on a cusp. **Drawing rules for the two bodies and the three hair layers
  live in `docs/MODELS.md`.**
- **Focus timer** lives in **`timer.jsx`**, its own provider nested inside
  `StoreProvider` (it reads the active task and logs sessions through the
  store). It used to be part of the store, which rebuilt that context every
  second and re-rendered every `useStore()` consumer in the app — the dock,
  the to-do list, the music bar, every open panel — whether or not it showed
  a clock. The nesting is what fixes it: `children` is an element created by
  StoreProvider, which no longer re-renders per tick, so React skips the
  subtree and only context consumers update. There are **two** hooks, and
  picking the wrong one undoes the whole thing:
  `useTimer()` is everything including `remaining`/`elapsed` (HudFocusCard
  and TaskPanel — they display live minutes, so ticking is correct), while
  `useTimerStatus()` is a memoised `{running, phase, timerMode}` for
  components that merely REACT to a session. `App` must use the status hook:
  reading the full context there puts App back on a 1Hz re-render and drags
  the whole tree along.
  The ticking `useEffect`
  depends only on `running` + `timerMode`; the completion callback is read
  through a ref to avoid recreating the interval when the active task changes.
  On completion it POSTs a `FocusSession` (used for "productivity hours"
  stats). `timerMode` is `"timer" | "stopwatch"` (persisted): stopwatch counts
  `elapsed` up open-ended and `finishStopwatch()` logs the rounded minutes as
  a session (sub-minute runs log nothing); mode switching is blocked while
  running. Pomodoro belongs to timer mode only. Mid-session `−1:00/+1:00`
  nudges (`nudgeTimer`) adjust `remaining` AND accumulate `nudgeSeconds`, so
  the progress bar's total stretches and the logged session reflects real
  planned time; nudges reset on start/reset/mode-switch/completion and are
  focus-phase only. Phase edges play a quiet procedural chime (`playChime` in
  `services/audio.js`) and post a system notification — permission is requested on
  the first ▶ press (never at boot); without that request `notify()` is
  permanently dead ("default" permission). `skipBreak` ends a break early
  into the next round; changing pomodoro settings mid-run no longer resets
  phase/round (only applies when idle). The ✕ reset arms first ("sure?")
  once a block has progress, since it discards unlogged time. The UI is `HudFocusCard`
  (top-left) — a SMALL VC2-style transport card: round pips, the time (nudge
  buttons flanking it), a thin progress bar, `✕ ▶/⏸ ✓ ⚙`, with
  mode/presets/pomodoro tucked behind the
  `⚙` expander, and a chromeless daily-goal/streak chip underneath
  (`🎯 focused/goal · 🔥 streak` — goal lives in `tasknook.dailyGoal`, streak
  math is `lib/stats.js`'s pure `focusStreak`, configured in TaskPanel's
  goal-ring section).
  The chip and TaskPanel show `focusMinutesLive` = the DB's completed
  sessions + the CURRENT running block's minutes — without the live part the
  app reads as "not tracking me" (user feedback).
  **Break nudge** (`lib/breaks.js`, toggle in TaskPanel beside the goal —
  the goal pushes, this says when to stop — `tasknook.breakNudge`): after
  `BREAK_NUDGE_MINUTES` (120) of unbroken
  PRESENCE, a 60s toast suggests standing up. The trigger is neither of the
  two obvious things, and both were tried:
  **focus-timer seconds is too narrow** — plenty of studying happens with a
  textbook and no timer running, and those people got nothing (user
  feedback); **app-open time is too broad** — TaskNook is half ambient
  furniture, people leave it running all day for the room and the rain, so it
  would scold someone out cooking dinner and make a cozy app feel like it was
  watching them. `isPresent()` splits the difference: the window is visible
  AND there's a sign of a human — an interaction within
  `IDLE_GRACE_MINUTES` (2), or a focus block running (deliberate study away
  from the keyboard is exactly what the timer marks). Being away does NOT
  reset the run immediately (a twenty-second alt-tab is not a break); it
  resets after `REST_MINUTES` (5) gone straight.
  It **stands down only while a pomodoro is actually RUNNING** — that already
  stands you up on a schedule and a second reminder would land mid-break, but
  merely having the setting enabled mustn't silence the nudge for someone
  studying without it.
  The sampler is its OWN always-on interval (`PRESENCE_TICK_SECONDS`, 15) and
  not the timer's 1Hz tick, because the whole point is to notice time no
  focus block is measuring; the counters are REFS, since they move on a timer
  and nothing renders from them (state would rebuild this provider's context
  for nothing). Deliberately in-memory — a reload starts the run over, a fine
  approximation of having got up. The rules are pure functions in
  `lib/breaks.js` precisely because they otherwise sit inside a
  `setInterval` that only runs in a live app; `breaks.test.js` covers them,
  including that an unattended app stays quiet. The toast and the toggle both
  word the threshold through `formatSpan`, so retuning the constant can't
  leave one of them claiming the old number ("120 minutes without a break" is
  not how anyone says it).
  The active-task name is the heading above it **only when one
  exists** — when idle there is NO heading and NO filler text; don't add any
  back. The card is `z-30` so the expanded options overlay the dock like a
  dropdown on short windows. `HudTasks` (top-right) is drawn straight on the
  backdrop with no card chrome: completed rows stay crossed-out, per-row ✕
  delete, ↻ routine toggle, ⠿ drag-reorder of active rows (within a group),
  quick-add posts a 25-min medium task into a selectable group, and tasks are
  partitioned under VC2-style group headers (`＋ group` creates one; deleting
  a group ungroups its tasks). Both hide via `visibility` while decorating.
  The `Dock` collapses to
  a single ☰ button (`tasknook.dockCollapsed`) and its top is
  `max(172px, calc(50% - 220px))` — clamped so a centred column can never
  climb into the focus card's corner on short windows.
  **Widget Mode** (`widgetMode`, persisted as `tasknook.widgetMode`) is
  toggled in `TopBar.jsx`. `HudFocusCard` owns both the normal HUD and the
  dedicated `FocusWidget` face; timer state remains in its existing provider.
  Keep this component mounted across mode changes so reset confirmation and
  timer controls retain their state. Its `skipIntro` ref prevents the normal
  HUD DOM from replaying its boot entrance when expanding from the widget.
  `App.jsx` hides the scene, drawers, dock and other HUD surfaces through
  visibility wrappers. Music stays mounted and playing; failure toasts remain
  visible. Widget mode overrides the timer's hidden/faded HUD preference.
  On Windows, `DesktopApi.set_widget_mode` removes the native frame and window
  buttons, fixes the window at 340x300 logical pixels, and restores the saved
  size, position and maximized state on exit. Native objects and saved chrome
  MUST stay private. `_set_widget_chrome` runs on the WinForms UI thread.
  Capture normal bounds AFTER restoring a maximized window, so later
  unmaximizing returns to the original app size. The mode label and header
  space use `.pywebview-drag-region` only after the bridge is ready; buttons
  stay outside it. This uses pywebview's existing drag handler and adds no
  public API methods. Browser mode uses a floating card; other native
  platforms keep their compact frame. Exit through the expand arrow or
  Escape. App handles widget Escape before visits, panels and decoration.
  **Always On Top** pairs with it, desktop-only: `desktop.py`'s
  `DesktopApi` class is passed as pywebview's `js_api` at `create_window()`
  (its private `_window` attribute is set right after, since the Api instance has to
  exist before that call), exposing `set_always_on_top(value)` to the
  frontend as `window.pywebview.api.set_always_on_top(...)` — a real
  Promise-returning call through to `Window.on_top`'s runtime
  setter, dispatched on the WinForms UI thread by `_on_native_thread`
  (bridge calls run on workers; a direct property write can fail in the exe).
  No restart is needed. `services/desktop.js` is the bridge: `hasDesktopApi()` feature-detects
  it, `onDesktopApiReady()` listens for pywebview's `pywebviewready` event
  (the bridge injects asynchronously, so it may not exist yet on first
  render even inside the real desktop window). `TopBar.jsx` only renders the
  Pin toggle once detected — a plain browser tab never gets
  `window.pywebview` at all, and there's no OS window for a tab to pin
  anyway. The preference persists (`tasknook.alwaysOnTop`) and re-applies
  once the bridge comes ready, so a relaunch comes back pinned exactly as
  left, same reasoning as the music bar's own resume-on-boot.
  **Design north star (user preference)**: VC2's UI — prefer chromeless
  on-scene elements (HUD text, small pills, bottom bars, popovers) over new
  drawers/dialogs; panels are for infrequent configuration.
  **Before drawing or changing an iso model, read `docs/MODELS.md`** — the
  declared spec for sprites: the five silhouette rules, the geometry and
  height reference, the shared helpers, the colour/opacity table, and the
  review loop. It is the authority on models.
  **Before touching any UI, read `docs/DESIGN.md`** — the full design-rules
  sheet (zone ownership map, motion rules, composition, tinting, the
  new-feature checklist). It is the authority on visual decisions.
- **Ambient audio**: `services/audio.js` is a procedural **mixer** — channels
  (`SOUND_CHANNELS`: rain, storm, snow, wind, fireplace, cafe, paper) play
  simultaneously, each at its own volume, via `setChannel(name, 0..1)` /
  `applyMix`. No audio files, works offline. The noise channels share one
  filtered-noise engine with per-channel presets; storm schedules thunder
  AND its own heavier droplet layer (its bed was the one that broke the
  dark-beds rule — lowpass 3200 at gain 0.8 read as static; retuned
  2026-08-19 to a darker, quieter bed with the identity in the one-shots),
  fireplace schedules crackles, the café murmurs under steam bursts and cup
  clinks, paper is one-shot-only page turns (no bed) — all one-shots
  route through the channel's master gain so its slider scales them.
  **Rain schedules droplet plinks on top of a dark noise bed** — the
  transients are what make it read as rain instead of radio static (user
  feedback, twice: re-tuned 2026-07-26 to a quieter, darker bed with drops
  varied in pitch, loudness (squared random — most far, few near) and
  stereo pan). Keep noise beds dark; brightness comes from one-shots. (A
  separate "soft rain" channel existed briefly and was cut — didn't earn its
  slot; iterate on the main rain instead of adding variants.)
  The mix lives in `soundMix` (`tasknook.soundMix`); since Web Audio needs a
  user gesture, a saved mix resumes on the first `pointerdown` after boot.
  `weatherMode` **and `timeOfDay` are both persisted** (`tasknook.weatherMode`
  / `tasknook.timeOfDay`, each whitelisted on read). Only the time used to be:
  the Weather-conditions matrix exists so ONE tap picks both axes, and a
  relaunch was giving back half the choice — "cloudy night" came back as
  "clear night".
  `weatherMode` (`off`/`rain`/`snow`/`storm`) is **VISUAL-ONLY** — its
  controls are the TopBar cluster's weather popover and the Weather panel's
  "Weather conditions" matrix (5 weather rows × 3 time pills; one tap sets
  BOTH weatherMode and timeOfDay, so "cloudy night" is a single choice —
  SkyOverlay tones clouds per time of day). The Sounds panel deliberately
  has no weather buttons, and neither weatherMode nor "Match my real
  weather" ever touches the sound mix (explicit user decision: a rainy scene
  without rain audio is a legitimate mood). The
  one exception: applying a saved ambience preset restores its snapshot of
  the mix, because that's what a snapshot is. `weatherMode` also has
  `cloudy` (WMO codes 2/3/45/48 map to it): no particles, just
  `SkyOverlay.jsx` — the ambient sky BEHIND the scene (first in App's DOM):
  twinkling stars + cratered moon at night, sun by day (low/warm at sunset,
  muted to 0.3 opacity under clouds), and CSS-keyframe clouds
  (`sky-drift`, deterministic star positions — no Math.random per render)
  that turn storm-dark for rain/storm. A huge iso floor can cover the whole
  sky — that's expected ("you're inside"). `WeatherOverlay.jsx`
  renders the matching full-screen visual (falling rain/snow, storm gets a lightning
  flash), and `Cottage.jsx`'s window shows the same weather via its `weather` prop.
  Music: stations are picked in `MusicPanel.jsx` but PLAY in `MusicDock.jsx` —
  a persistent App-level component (bottom-centre transport bar + an
  off-screen 320×180 player), so music survives closing the panel and hides
  via the same `visibility` wrapper while decorating. YouTube stations use
  the IFrame API: play/pause, volume (`tasknook.music.volume`), a **seek bar
  with times** (a ~1Hz poll of `getCurrentTime`/`getDuration`/`getVideoData`
  also feeds the current TRACK title into the bar; absurd/zero durations mean
  a live stream → LIVE badge, no seeking), and `⏮⏭` that move through
  **tracks** for playlist stations (`previousVideo`/`nextVideo`) but through
  **stations** for single videos. Playlists start via an explicit
  `loadPlaylist()` in `onReady` (more reliable than autoplay playerVars);
  single videos loop via the `playlist` doubling trick; a track that errors
  inside a playlist is auto-skipped (bounded at 5 consecutive) instead of
  killing the station. Spotify
  stations embed Spotify's compact 80px player (Spotify keeps its controls).
  **The track title is a LINK OUT** (`stationUrl` in `lib/musicLink.js`) — a
  real `<a target="_blank">`, not a click handler, so middle-click,
  ctrl/⌘-click and right-click→copy-link all work. A playlist links to the
  track PLAYING (`watch?v=…&list=…`, from the poll's `video_id`, also saved in
  the resume record so the cued state links right too), not to the list's
  first track. `target` is load-bearing: pywebview's WebView2 only routes to
  the system browser via its new-window request, and the `else` branch of that
  same handler NAVIGATES the app window — a plain link would replace TaskNook
  with YouTube, in a frame with no back button.
  **The bar HIDES without stopping** (`tasknook.music.collapsed`): the ⌄ folds
  it to one pill, same idea as the Dock's ☰, and the pill tints `glow` while
  something's playing. It must stay a STATE, never an early return — the
  off-screen player is a sibling of the collapsed/expanded branch, so
  unmounting to hide would destroy it and make "hide" mean "stop". Stopping is
  the clock cluster's music toggle and the Sounds panel's On/Off; the bar's ✕
  and its 🎧 shortcut are both gone (user feedback: the headphones weren't
  useful, and an ✕ that killed playback was the wrong verb for a hide).
  `MusicDock.test.jsx` guards the hide-doesn't-unmount invariant and the
  link's `target`; both were verified by mutation.
  Two failure states, deliberately distinct: the API script failing to load =
  "needs internet", a player error = "won't play" (station-specific).
  YouTube bot-flags automated browsers (ERR 150 even headful), so transport
  playback can only be truly verified by a human in the real app. All 7
  built-in stations verified valid + embeddable via YouTube oEmbed
  (2026-07-26).
  **The bar RESUMES across launches**: `tasknook.music.on` brings the
  transport back, and `tasknook.music.resume` (station key, playlist index,
  seconds, title/duration — written ~every 5s while playing, on every pause,
  on pagehide, and on player teardown) lets the boot mount CUE the saved spot
  instead of autoplaying. Deliberate: there is no user gesture at boot, so
  autoplay would be blocked anyway — cueing shows the saved track and time
  with ▶ armed, and the first press resumes exactly there. Only the FIRST
  player mount after launch may cue (a later mount is a real station click
  and plays as always); the bar's track state is SEEDED from the record so
  the position shows before the player even loads, and the 1Hz poll skips
  CUED/UNSTARTED states (a cued player reports duration 0, which the bar
  would misread as LIVE and wipe the seed). Singles loop by hand on ENDED —
  cueVideoById drops the constructor's doubled-playlist loop. Spotify
  stations get the bar back but not the position (the embed owns playback).
  Station model: built-ins + pasted YouTube/Spotify links —
  `lib/musicLink.js` resolves a link to a
  `{provider, id, kind?}` station, persisted to `localStorage`
  (`tasknook.music.custom` / `tasknook.music.station`). No API keys or fees involved
  on either side.
  **Settings → "Music on startup"** (`store.jsx`'s `autoResumeMusic`,
  `tasknook.autoResumeMusic`, default on) gates the resume-on-boot behaviour
  above: with it off, a launch always starts silent even when the previous
  session ended mid-song. Both places that read "was music on when the app
  last closed" — `musicOn`'s own `useState` initializer in store.jsx and
  MusicDock's module-level `BOOTED_WITH_MUSIC_ON` — check this same flag, so
  they can't disagree about whether a given launch resumes.
- **Ambience conflicts**: manually picking a weather visual or time of day
  while "Match my real weather" is on turns auto-match OFF (the user's pick
  wins; auto-match's internal appliers bypass this) — and turns "Random
  weather" off too, the same rule, since a manual pick has to win over every
  automatic source of `weatherMode`. Enabling auto-match or random weather
  each switches the other off as well; only one may drive the sky. The iso
  room takes
  `timeOfDay` too (`ISO_TIME`: window sky/orb + string-light brightness) —
  don't let a new scene hardcode night again. **Time of day has to reach the
  BACKDROP and the room's own surfaces**, not just the window: `SkyOverlay`'s
  `DAY_LIFT` brightens the sky behind everything and `ISO_TIME.lift` washes the
  walls and floor (never the furniture — that would flatten every colour the
  user picked). Both were once so timid that day and night looked identical.
  `DAY_LIFT` is a **measured ceiling, not a taste knob**: the to-do list is
  drawn straight onto the backdrop in cream with no card behind it, so
  `SkyOverlay.test.js` composites the wash over every theme's darkest stop and
  fails if contrast drops below WCAG AA — and also fails if the value creeps
  back down to invisible.
- **Time of day can follow the CLOCK** (`autoTimeOfDay`,
  `tasknook.timeOfDay.auto`; bands in `lib/daylight.js`) — no location, no
  network, so it works offline like everything else. Mutually exclusive with
  "Match my real weather", which also owns the time of day and does it better
  when available (real sunrise/sunset knows your latitude and the season); both
  writing one value would just be two appliers racing. A manual pick switches
  both off, same rule the weather setters already follow. "Sunset" covers dawn as
  well as dusk — there is no separate sunrise scene and the warm low sun reads as
  either.
- **Real-world weather**: `WeatherPanel.jsx` + `lib/weather.js` hit Open-Meteo
  (free, no API key) for current conditions — browser geolocation first, falling
  back to manual city search via Open-Meteo's geocoding endpoint. This is the one
  feature that needs internet + a location; everything else in TaskNook is fully
  local/offline. "Match my real weather" (`autoMatchWeather` in `store.jsx`) maps
  the fetched WMO weather code to `weatherMode` and the sunrise/sunset window to
  `timeOfDay` (`night`/`sunset`/`day`), refreshing every 15 minutes while enabled.
  **"Random weather"** (`autoRandomWeather` in `store.jsx`, `tasknook.weather.random`)
  is its offline sibling: no location, no forecast, just `weatherMode` drifting
  on its own every `RANDOM_WEATHER_INTERVAL_MS` (30 minutes, `lib/weather.js`)
  via `nextRandomWeather`'s weighted transition table — conditions persist and
  drift through neighbours rather than jumping between extremes (clear can't
  roll straight to storm; a storm eases back to rain before it can clear), the
  same "like real life" reasoning VC2's own weather draws on. `leaves` is
  excluded from the rotation, same rule as auto-match: it's a season, not a
  forecast, so it stays a manual pick. All three ways of driving `weatherMode`
  (manual pick, auto-match, random) are mutually exclusive — turning one on
  switches the other two off, the same triangle `autoTimeOfDay` already forms
  with auto-match. Unlike `autoTimeOfDay`'s effect, the roll schedule persists
  its next-fire time (`tasknook.weather.random.nextRollAt`) across reloads: the
  clock doesn't pause when the app is closed, so reopening past a scheduled
  roll catches up immediately rather than waiting out a stale timer — same
  reasoning as the music bar's resume-on-boot. A `weatherModeRef` feeds the
  roll its current condition without putting `weatherMode` itself in the
  effect's deps, which would otherwise tear down and reschedule the timer on
  every single roll.
- **Dates**: format dates with **local** parts, not `toISOString()` (which is UTC
  and shifts the day for negative-UTC users). See `toISO()` in `CalendarPanel.jsx`.
  The backend buckets focus time by local `date.today()` for "today" stats.
- **Styling**: Tailwind with a custom cozy palette in `tailwind.config.js`
  (`night`, `plum`, `wine`, `rose`, `blush`, `glow`, etc.). Reusable classes
  `.glass`, `.pill`, `.cozy-scroll` are defined in `src/index.css`.
  `.cozy-scroll` paints a plum scroll-shadow at both edges, which only works
  INSIDE a glass card — on the backdrop it has nothing to blend into and reads
  as a dark slab laid over the room. Chrome drawn straight on the scene (the
  HUD to-do list) adds `.cozy-scroll--bare`, which keeps the scrollbar styling
  and drops the wash. The fade isn't reproduced with a mask: the list is
  auto-height under a cap, so with two or three tasks nothing scrolls and the
  first and last rows would be washed out permanently to hint at a state that
  rarely happens.
- **Theming**: `night`/`plum`/`wine`/`rose`/`blush`/`petal` map to
  `rgb(var(--color-x) / <alpha-value>)` — the vars are **space-separated RGB
  channels, not hex**, so Tailwind's opacity modifiers (`bg-rose/40`) keep
  working. Don't change that format. `--color-void` is used only by `<body>`'s
  gradient in `index.css`; `cream`/`glow`/`amber`/`sage` are fixed and never
  re-tint. Presets are `[data-theme="abyss|shore|linen|walnut"]` blocks in
  `index.css`; `App.jsx` stamps `data-theme` on `<html>` (not its own root) so
  `<body>`'s gradient sees it. The `custom` scheme has **no CSS block** — 
  `lib/palette.js`'s `derivePalette(hex, surfaceHex?)` builds the ramp from
  the picked colour's hue/saturation and `App.jsx` sets the vars inline on
  `<html>` (inline wins over `[data-theme]`); switching back to a preset must
  `removeProperty` each `PALETTE_VARS` entry or the custom colours would stick.
  The optional second colour (`tasknook.customSurface`, null = follow accent)
  gives the DARK stops their own hue — teal accent on warm brown surfaces —
  while their lightness stays the fixed ramp, so no backdrop pick can break
  the legibility guarantee (pinned in palette.test.js).
  Backdrop finish is a separate persisted preference (`tasknook.backdrop`):
  `gradient` keeps the time-of-day sky washes and `solid` uses a flat,
  theme-derived `--color-night` base while retaining discrete sky/weather
  details. `index.html` pre-stamps `data-backdrop` alongside the motion boot
  attribute to avoid a wrong-finish flash before React mounts.
  The pick maps faithfully onto the ROSE accent (hue, saturation, and its
  lightness within 52–72%); blush/petal grade off it and the dark surfaces
  keep fixed low-lightness stops — that fixed dark floor is what guarantees
  text stays legible for any colour.
- **Furniture is free**: every catalog item can be placed immediately. The dormant
  focus-minute unlock store was retired rather than pricing decorations people
  already had; migration d4e5f6a7b8c9 removes the unused server ledger.
- **Room decoration (freeform)**: the scene's decor is not hardcoded — it's a
  layout of `{id, item, x, y, tint?}` placements the user arranges by dragging
  in edit mode (Room panel → Decorate). `lib/room.js` is the pure model: the
  item catalog, `GRID` snapping, `clampToRoom` (**the only placement rule** —
  the origin stays inside `ROOM_BOUNDS` so items stay grabbable; an item's
  `zone` is just its spawn point and panel grouping, never a constraint),
  painter's-order `sortForRender` (**pure depth**: flat `layer:-1` rugs first,
  then by `y` — no per-kind ordering, an item's depth is wherever the user put
  it), presets, and `validatePlacements` (tolerant: unknown items and invalid
  tints are dropped so catalog changes can't brick a saved room).
  **Recolouring**: sprites paint their main material with
  `var(--tint, <classic colour>)`; the placement `<g>` sets `--tint`. The
  picker is `RoomTintPicker.jsx` — an HTML popover (bottom-centre of the
  scene, the spot the focus timer vacates in edit mode) with a hex field,
  full H/S/L sliders and `TINT_SWATCHES` quick picks; hex/sliders are the
  primary controls because the desktop WebView has no native colour dialog
  (same trade-off as SettingsPanel). Items with no sensible material opt out
  via `tintable: false`; shade details are translucent black overlays, not
  fixed darker hues, so they read over any tint.
  **Room size**: gone with the card. The flat scene is full-bleed now, so
  the old `roomScale` slider had nothing left to scale and was removed from
  the Room panel (2026-08-10); `tasknook.roomScale` lingers in old storage,
  read by nothing. Fixed items (`fixed: true`, e.g. the garland) are
  **singletons pinned to their SPAWN position** — they can't be dragged, so a
  duplicate spawned anywhere else could never be nudged back;
  `validatePlacements` collapses duplicates and re-homes them, healing layouts
  saved before that rule existed. Sprites live in `components/RoomItems.jsx`, each
  drawn around an ORIGIN at (0,0) — the point touching its surface — usually
  by wrapping the original hand-placed artwork in a `translate(-ox,-oy)`; the
  `default` preset therefore reproduces the classic scene exactly. Drag logic
  (pointer events → `getScreenCTM().inverse()` → snap → clamp) is inside
  `Cottage.jsx`. Persistence: DB (`user.room_config` via GET/PUT `/api/room`)
  with a `tasknook.room` localStorage mirror for instant paint; saves are
  debounced 600ms; on boot the server copy wins, and an empty server adopts
  the local layout. RoomPanel previews reuse the same sprites in tiny SVGs
  with instance-scoped lamp definitions; cottage thumbnails also scope their
  paint IDs. Pointer capture is taken on the **`<svg>`**, not the item's
  `<g>`: `sortForRender` reorders those groups as `y` changes mid-drag, and a
  moved/recreated captured element silently drops the capture. `pointercancel`
  is handled alongside `pointerup` (touch drags fire cancel, not up) and
  `touch-action: none` is set while decorating, or a touch drag pans the page
  instead of moving the item. On reconcile, a server layout of `[]` is a
  deliberate empty room and must win — only `null` (never saved) may be
  overwritten by the local layout.
- **Scene sizing & animation**: the flat scene is **FULL-BLEED** (owner
  decision, 2026-08-10 — the card era's centred `min(90vw, 84vh)` sizing is
  gone): the svg fills the viewport with `viewBox "-320 0 1280 480"` and
  `preserveAspectRatio="xMidYMax slice"`, so the wall runs edge to edge, the
  desk anchors the BOTTOM of the window (first-person at your desk), wide
  windows crop the wall's sides and ultra-wide ones crop upward into wall
  that extends above the viewBox for exactly that reason. Decor coordinates
  were untouched — the viewBox widened symmetrically about the old canvas,
  so saved placements land where they always did, and `clampToRoom` still
  bounds them to the original room area around the desk. Verified by
  headless screenshot at 16:9. Idle ambience (plant sway, garland twinkle, lamp breathe) is **CSS**
  keyframes, not framer-motion: CSS owns ambient motion independently of
  React updates; the resolved reduced-motion preference disables it. SVG
  needs `transform-box: fill-box` or those rotations pivot about the canvas
  origin. Item pop-in/drag-lift *is* framer-motion, on an **inner** `<g>` —
  framer-motion writes its own inline `transform`, which on the positioning
  `<g>` would overwrite `translate(x,y)` and fling the item to the origin.
  `Cottage` is memoized and room callbacks stay stable. Timer ticks remain
  confined to the separate timer provider and its consumers.
- **Isometric home**: the default decoratable room, toggled from
  the Room panel (`isoPreview`, localStorage) — it swaps in for `Cottage` and
  keeps its OWN layout:
  `{ w, d, placements: [{id, item, gx, gy, rot?, tint?}] }`
  in tile coordinates, resizable 3–48 per axis (resizing re-clamps footprints
  onto the floor; the camera's zoom-out limit scales with the room, and
  IsoRoom is `memo`'d — a 48×48 lot is thousands of SVG nodes and must not
  re-render on timer ticks). **The iso room is the DEFAULT scene** (`isoPreview`
  defaults on; the flat cottage is the opt-out throwback, its card
  drop-shadow removed so it sits into the backdrop). Layouts also carry
  `env` ("room" default, stored
  implicitly; "garden" = open-air: grass floor, soil lip, NO walls — wall
  decor is dropped by validation and hidden from the panel). **The Room panel
  sells envs as FLOOR choices** (Boards 🪵 / Dark boards 🟫 / Terracotta 🧱 /
  Stone 🪨 / Grass 🌿 — owner decision, 2026-08-10: "setting" was a second
  room-identity concept fighting the presets for the same job, and the floor
  material is what you actually see); each floor still brings its env along
  (window, string lights, lip colours) and sets a walls DEFAULT, which the
  panel's separate WALLS row overrides — `walls` on the layout, one of
  full/low/none, stored only when it differs from the floor's default and
  mirrored in `routes/room_profile.py`'s `ISO_WALLS` (same both-languages drift contract as
  env). Open air hides the window and string lights, and turning walls off
  drops wall decor via the same announced reshape as everything else.
  Layouts also carry `mask` —
  **the floor is a tile mask** (d row-strings of w "0"/"1"s) painted in the
  Room panel's drag-to-draw floor-plan grid, so any shape works: the floor
  is per-tile clipPath'd under one gradient sheet, drags refuse void tiles
  (the item stops at the shape's edge), and validation relocates stranded
  items to the nearest free spot or drops them. Legacy corner-`cuts` saves
  convert via `cutsToMask`.
  **Walls and the front lip are asymmetric, and that asymmetry is the whole
  trick.** `lipRuns` is per tile EDGE — every viewer-facing rim gets the
  slab's 7px thickness, including the rim around a hole punched mid-floor,
  because that rim is exactly what you can see of a hole. `wallRuns` is per
  ROW/COLUMN: only the lot's back SILHOUETTE (the first floor tile you meet
  walking away from the camera). It used to be per-edge too, which is wrong
  the moment a floor plan isn't a rectangle — a wall stands 118px tall and
  its face shows through the void it faces, so a notch painted anywhere but
  the true back raised a full-height slab through the middle of the room with
  only a tile's worth of floor to hide its base. Walls belong where there is
  nothing behind them. The lip is drawn BEFORE the floor for the matching
  reason: its skirt hangs straight down in screen space, so at a concave
  corner it reaches into the top corner of the tile in FRONT of it — and that
  tile is nearer, so letting the floor paint over the intrusion IS the
  occlusion. Move it back after the floor and every step in a floor plan
  grows a dark wedge. Edit-mode keyboard: Backspace/Delete removes the
  selection (unless typing in an input), Escape exits decorating (App's
  handler, before panel-closing). A freshly added item is auto-selected
  (`lastIsoAddedId` → `highlightId`), and the selection chrome (dashed
  footprint + ⟳/✕) renders as the LAST svg layer so nearer furniture can't
  bury it. **Personas**: items with `persona: true` (the Resident 🧍) are
  little people — drop one whose CENTRE lands on an item with a `seat`
  height (stool/sofa/bench/cushion/bed) and `seatFor` seats them there at
  render time (snapped to the seat's centre, +0.15 gy so they draw in front
  of the backrest, lifted by the seat height, sitting pose); over SOFT
  GROUND (explicit catalog `softSeat: true`, currently rugs and blankets)
  `seatFor` resolves a floor-sit with
  `soft: true` — shared, so one rug seats many — and forces the Cross-legged
  pose. Chairs keep the character's saved Relaxed / Ankles crossed /
  Cross-legged style. Beds reuse that resident's complete customized model in
  the flat sleeping pose, then repaint the bed's own duvet in front so they
  look tucked in without a generic second body; the sleeper and blanket follow
  the bed's orientation together. Other lie-on furniture stays uncovered.
  **Humans never wander**
  (the seated life, 2026-08-19): the wander interval is the PETS' engine
  now, and a persona stays exactly where you settled them. Personas still
  use a CSS transform + transition (the glide) instead of the attribute
  transform others use — a carry's set-down and the pets' roaming share
  the plumbing.
  **The glide is paced by `glideMs` (lib/motion.js): constant screen speed
  (`WALK_SPEED`), rounded to whole steps of `STEP_S`, capped in steps.** It
  was a fixed 2.6s whatever the distance, so speed varied ~4× under legs
  cycling at one rate — ice-skating. `useGlide` (IsoPlacedItem.jsx) is the one
  clock: it computes each glide's duration at render time (same commit as
  the transform change), knows when a glide is actually IN FLIGHT
  (`moving` — it used to mean "displaced from home", which is true forever
  after the first wander, so figures marched in place indefinitely), and
  picks `facing` from the screen direction of travel (sprites are drawn
  facing left; +x mirrors them, XOR'd with the rot mirror). While moving, a
  resident scissors stiff legs from the hip (`leg-stride-a/b`), swings its
  arms AGAINST them (`walk-arm-a/b` — the NEAR arm rides leg A's clock and
  leg A is the FAR leg; that's what contralateral means), and carries
  everything above the hips as one mass on two clocks: `walk-bob` per STEP,
  `walk-roll` per STRIDE. The animals gate their trot on `moving` too.
  These walk classes are CUES, not ambient loops — they start
  when a glide starts, take NO `--phase`, and every limb shares the stride
  period 2×STEP_S (only the body's bob is per STEP — a body drops once per
  FOOTFALL, and there are two of those to a stride);
  motion.test.js pins the CSS periods against STEP_S (a
  both-files drift guard) and the two glide sites' shared clock. **What made
  the first cut read as clockwork was all timing, not artwork** — see
  docs/DESIGN.md's "Motion" for the four fixes (linear leg sweep, 50/50
  stance/swing, fused bob+roll stalling at every stop, and a `GLIDE_EASE`
  that varied speed 15× inside one glide while the legs cycled at a fixed
  rate). Arm gestures stand down mid-stride, both halves of the two-part
  ones. No knees,
  no rAF, no sprite sheets on purpose: bodies are slider-parametric SVG and
  the scene is memo'd, so CSS classes gated by local state are the substrate
  that survives.
  Seated residents TYPE (`.resident-type` arm bob) while a focus block runs
  (`working` prop = `running && phase === "focus"` — a boolean, so the
  memo'd scene only re-renders on start/stop, not per tick). Items with
  `roamer: true` (the cat) share the wander engine with cat rules: awake
  walking pose while out roaming; once its spot overlaps any `layer:-1`
  item (rug/blanket) it curls up asleep and mostly stays — how mostly is
  the TEMPER now (see below).
  **PETS are yours to pick up and to name** (owner request, 2026-08-18).
  At home, `walkableBy` arms roamers alongside personas: dragging a cat or
  dog picks it up (each has a real `held` scruff-hold drawing — stretched
  body, dangling hind legs — pinned by IsoItems.test), the landing rule is
  `petCanStand` (the persona rule WITHOUT the seat exception: there's no
  seated-pet drawing), and the store's `walkIsoPersona` accepts
  persona-or-roamer, still refusing furniture. A pet's IDENTITY — `name`
  (≤16 chars), `temper` and `look` — lives ON its placement, because a pet IS
  a placement: two cats are two rows, and removing one takes its name along.
  The LOOK is the coat/breed (`CAT_COATS`: ink/ginger/grey tabby/tuxedo/
  calico/siamese/tortoiseshell; `DOG_BREEDS`: golden/shiba/corgi/dalmatian/
  husky; `BUNNY_COATS`: cloud/snow/cocoa — lib/isoCatalog.js
  owns the vocabulary, `CAT_COAT_STYLES`/`DOG_BREED_STYLES` in IsoPetItems.jsx
  the artwork, same catalog-vs-artwork split as rotations): purely visual,
  default stored implicitly, per-species whitelist on the client, one flat
  `PET_LOOKS` whitelist in `routes/room_profile.py` (bounded-not-knowing, same stance as rot;
  drift-guarded in test_room.py). The classic drawings stay tintable; named
  looks paint FIXED palettes — a teal calico isn't a calico. Breeds change
  SILHOUETTE, not just palette (corgi: 60% legs with the body dropped to
  meet them — the drop rides a wrapper INSIDE the animated group, per the
  attribute-vs-animation rule). Animals' SIDE poses trot on `leg-trot`, a
  fore-aft sweep on DIAGONAL pairs (near-front with far-rear) — the same
  pedalling-not-walking fix the residents' stride made; front/back facings
  keep the `leg-step` piston, since legs seen end-on lift, not sweep.
  `PET_TEMPERS` (mellow default/curious/sleepy, lib/isoCatalog.js) reaches
  the wander engine as three numbers — move chance per tick, soft-spot
  stickiness, drift range — so a curious pet ranges the room and won't
  settle while a sleepy one barely leaves its spot; "mellow" is stored
  implicitly (the env/walls contract) and the key list is mirrored in
  `routes/room_profile.py`'s `PET_TEMPERS` (both-languages drift guard in test_room.py,
  which also pins the name/temper round-trip — the backend bounds the
  values without knowing which items are pets, same stance as `rot`).
  The **Pets section lives in the Profile panel** ("who you are, and who
  lives here"): one row per placed pet — real sprite thumbnail, name field
  (saves on blur), temper pills. The name shows above the pet while you
  carry it (HeldFigure's `label`, which also restored the carried guest's
  tag on visits).
  **Things on tables**: an item marked `stacks` whose centre lands on one with
  a `surface` height renders lifted onto it (`surfaceFor` →
  `stackedPlacement`) — render-time only, same as seating, so persistence and
  the drag engine know nothing about it. It **keeps the spot it was put down
  on**, clamped so its footprint stays on the surface; it used to snap to the
  surface's dead centre, which meant one table could only ever show ONE thing
  — a second item drew at exactly the same point and was invisible however far
  apart the two were written. Eight items across the shipped presets were
  hidden this way (a mug inside a computer; four hall tables each with a mug
  inside a bookstack). The test that guards this compares RESOLVED positions,
  not written coordinates, because the clamp can bring two different ones
  together. RoomPanel's preset thumbnails resolve stacking too, or they show
  the mug on the floor beside the desk.
  Micro-ambience is CSS one-shots: mug steam, aquarium bubbles, pond
  ripple, plus SkyOverlay's rare shooting star (night, clear sky) and
  passing bird (day) — rarity = a long animation cycle where the visible
  part is a sliver. All motion classes are in the `prefers-reduced-motion`
  block, and motion stays OUT of reading zones (HUD corners) by design.
  **Ambient loops are desynchronised per item by two inherited custom
  properties** that IsoRoom's `ambienceVars(gx, gy)` sets on each placement
  group: `--phase` (a negative `animation-delay`) and `--dur-scale` (period
  ×0.90–1.12, spent by the long loops — sways, gestures, ear flicks, the light
  pools, and the flame/pool pair, whose periods must MATCH so a flame and the
  light it casts stay on one clock). CSS variables inherit, so those
  two properties reach every animation inside the sprite — a new sprite is
  desynchronised for free, but a new ambient *class* must declare
  `animation-delay: var(--phase, 0s)` AFTER its `animation` shorthand (which
  resets delay) or it silently reverts to lockstep. Without this 45 plants
  swayed as one body and 44 stars shared 9 delays, blinking in groups of five.
  Derive from the tile, never `Math.random` — the scene re-renders on a timer
  and a changed value restarts every animation. The phase is in HUNDREDTHS
  because it's only worth what it is modulo the loop it delays: tenths gave the
  0.5s loops (`leg-step`, `resident-type`) five positions, so eight seated
  residents typed on four beats. `room-breathe` pulses OPACITY
  and is for lamp pools and water, not bodies (a person went half-transparent
  every three seconds); living things scale, via `body-breathe`/`cat-breathe` —
  which now includes the birdcage's bird, the last living thing left fading.
  **Residents have IDLE GESTURES** — yawn (head back + an opening mouth),
  stretch (both arms), glance (head turn) and rub an eye (one arm up to the face
  + the head leaning into it). Pure CSS, four cycles of PRIME length
  (53/79/89/101s) drifting against each other so the sequence takes hours to
  repeat; each action is 3.2–4.0s, adding up to ~19% of the time in motion (the
  first cut held percentages instead of seconds and hit 37%, which is a fidget).
  Three rules a new gesture must follow, each learned here: `--phase` is
  MULTIPLIED to cover its own cycle (raw, it makes the whole room yawn in the
  same 7s window and then freeze together); keyframes start AND end neutral, and
  a rest state that can't be a transform goes in a presentation attribute (the
  mouth, or reduced motion leaves everyone gaping); and one element per moving
  cycle, so the head is three nested wrappers. Arm gestures yield to
  `resident-type` while a focus block runs — hands on a keyboard are already the
  animation — but the head never does, because yawning at your desk is the point.
  `motion.test.js` pins the duty cycle and the two-part gestures' shared clock.
  **A BREAK is visible in the room.** The prop is `activity`
  (`"focus" | "break" | null`) — one string rather than two booleans, because the
  states are exclusive and it still changes rarely enough that the memo'd scene
  only re-renders on a phase edge. On focus the seated resident types; on a break
  they put the keyboard down, a steaming mug appears in the near hand, and
  `break-stretch` plays ONCE as a cue (no `--phase`: it answers something you did,
  so it lands when it happens rather than somewhere in the next 89 seconds). The
  mug lives INSIDE the arm group so it tracks the hand through every gesture, and
  both halves of the eye-rub stand down while it's held — at 186° the arm would
  swing a cup over the face upside down. Before this, `working = running && phase
  === "focus"` meant a break was indistinguishable from idle in the room; the only
  break-specific visual anywhere was the `you` persona's thought bubble.
  **Animals gesture too**: `tail-sway` on the WALKING poses (a continuous
  counterbalance — `tail-flick` is a rare twitch and was only ever on the sleeping
  poses, so a prowling cat's tail was frozen stiff over its back while its legs
  stepped underneath) and `ear-twitch` on the near ear.
  See docs/DESIGN.md's "Motion" for the full rules and the measured budget.
  `ISO_PRESETS` (Loft ⭐ / Cozy study 🕯️ / Cozy cabin 🪵 /
  Secret garden 🌿 / Corner café 🥐 / Reading room 📚 /
  Study hall 🧑‍🤝‍🧑 / Terrace 🪴 / Autumn yard 🍂 / Empty room 🫙) are whole-layout
  replacements that set floor size, env and shape too and use `tint`/`rot`
  for mood (applied via validate so preset `cuts` shorthand becomes a mask);
  preset coordinates must be
  half-snapped and in-bounds AS WRITTEN — the
  preset test asserts clamp-stability, so a sloppy coordinate fails CI, not
  the user.
  **A room can pass every footprint check and still read wrong**, because
  the collision test works in GRID space and the eye works in SCREEN
  space: anything taller and further back lands visually ON what's in
  front of it. In the Secret garden a flowerbed two rows behind the
  hammock sat inside its sling, and a rock behind the bench grew out of
  the resident's head — both legal, both wrong. Look at the room.
  **Four rooms were decluttered after being photographed** (user feedback,
  "a little too cluttered"): Cozy cabin 27 → 15 (its back quadrant was a
  storage pile — crates, ladder, basket, radio and two oversized monsteras in
  one corner, plus three rugs and four light sources), Corner café 47 → 17,
  the Autumn yard recomposed, and Secret garden 27 → 15 (it had an
  office DESK and laptop standing on the grass, with a stool and stacked
  crates beside them). Two lessons worth keeping:
  **cutting alone can overcorrect** — at 17 pieces the café rattled around a
  12×9 floor and read as empty, so the ROOM shrank to 9×7 rather than the
  furniture growing back; and **a preset can be the right size and still read
  as random** — the Autumn yard was always 15 pieces, but evenly distributed.
  Grouping them into three clusters (the sitting corner, the job half-done,
  the harvest) with open ground between is what made it a place. Count is
  necessary, composition is not optional.
  **Autumn yard** is the seasonal preset and the reason the autumn set exists
  as a set. Open air (garden env), FOURTEEN pieces — the temptation
  with a themed room is to use every piece in the theme, and the wreath is
  deliberately left out because there is no wall to hang it on. Two things
  needed fixing after looking at it: three pumpkins half a tile apart read as
  one STACKED on another (they're 16px tall and the grid is 24px, so anything
  short wants a full tile between it and its neighbour), and a summer-green
  birch and bush beside two maples made the season read as ambiguous — both
  now carry autumn tints.
  **Preset rooms are meant to be clean and functional — a target of about
  FIFTEEN pieces, not a showcase** (user decision).
  **NPC residents live only in the COMMUNAL presets** — the cafés, the
  Reading room, the Study hall (owner decision, 2026-08-09). Personal rooms
  ship their seats empty: a stranger studying at your desk reads wrong when
  the app has a `you` persona, while an empty desk chair or pond bench is an
  invitation. A café with nobody in it reads as closed, so the communal
  rooms keep their people. **The two café presets merged** (owner decision,
  2026-08-10): Morning café's facing-chair table sets joined Corner café's
  counter run — two cafés that each had half of a café was a preset slot
  spent twice — and the Morning café preset was retired; its customer moved
  with its tables. The presets are NOT a
  shop window. A new piece belongs
  in the picker; it does not have to be placed in a built-in room, and the
  built-in rooms are deliberately left alone. There WAS a test asserting every
  catalog key appeared in some preset, and following it produced exactly what
  the user then rejected twice — crowded rooms ("more minimal is better than
  crowded", then "we do not need to touch our preset rooms"). The test is
  gone; don't reintroduce it. A room gets ONE rug, and when a piece has
  nowhere to go without crowding, the answer is to leave it in the picker.
  Placing into a preset at all is not eyeballing: dump the floor occupancy
  first (tile map of what's taken), because the two bugs this produced — a jar
  stacked invisibly on a mug, a cat spawned inside a chair — both came from
  guessing coordinates. Wall decor needs its own check: the Reading room and
  Study hall had bookshelves along the ENTIRE back wall, so an arch and a
  window placed there were drawn behind the shelving and invisible. A wall
  that's already full has no room for architecture.
  Placing into a preset is not eyeballing: dump the floor occupancy first
  (tile map of what's taken), because the two bugs this produced — a jar
  stacked invisibly on a mug, a cat spawned inside a chair — both came from
  guessing coordinates. Wall decor needs its own check: the Reading room and
  Study hall had bookshelves along the ENTIRE back wall, so an arch and a
  window placed there were drawn behind the shelving and invisible. Opening a
  bay (dropping three shelves) is the fix; a wall that's already full has no
  room for architecture.
  `ISO_MAX_ITEMS` is **150** (backend bounds a payload at 200). It was 60,
  which silently truncated the Study hall — a 16×12 room with four tables,
  sixteen chairs, people in them and shelving along two walls is ~75 pieces.
  Room SIZE was never the constraint: the floor has gone to 48×48 all along,
  and a full hall renders in ~2,500 SVG nodes. `DEFAULT_ISO_PRESET` is what a fresh install opens on (the ⭐
  marks it, so move the star if you move the default) and a test asserts it
  survives validation with every item intact — a starter room that quietly
  loses furniture on first paint is the worst possible first impression.
  **Furniture facings use the complete model.** Ground GLBs have four saved
  directions, including actual rear geometry. `backView` describes only the
  fallback SVG artwork; it does not restrict the production GLB. Wall decor
  keeps two mounting sides; customized actors keep their existing pose system.
  See [the direction contract](../docs/ROOM_LAYOUT_DIRECTIONS.md). **The scene is full-bleed, not a card**: the SVG fills the
  viewport and a camera flies over it — wheel zoom anchored at the cursor,
  drag-on-empty-space pans, double-click recenters, all plain viewBox math
  (`tasknook.isoView`, clamped so the room's centre can't leave the view).
  The wheel listener is added manually with `{passive:false}` — React's
  onWheel is passive and can't preventDefault.
  Catalog metadata lives in `lib/isoCatalog.js`; behavior lives in
  `lib/isoRoom.js` (footprints, half-tile snapping,
  depth sort by front corner, validation), projection in `lib/iso.js` (2:1
  dimetric; `project`/`unproject` are exact inverses — that's what makes
  grid-dragging work), preset data in `lib/isoPresets.js`, and sprites
  registered in `IsoItems.jsx` (large themed families belong in their own
  `Iso*Items.jsx` modules; every sprite is drawn for a footprint at grid
  (0,0), and linear projection makes it relocatable by translate). Floor
  materials live in `IsoFloorSurface.jsx`, picker thumbnails in
  `IsoRoomPreviews.jsx`, and the scene + drag engine in `IsoRoom.jsx`.
  Screens share one helper: `ScreenFace` draws the glass inset into its
  bezel plus a hint of a picture, and the television, the TV unit's set and
  the monitor all call it — the unit's set was visibly plainer than the
  standalone TV the moment that existed. `tv` and `laptop` are placeable
  and `stacks`, as well as being parts of `tvunit` and `desk`: what sits ON
  furniture should be movable. A bare desk receives the laptop GLB; an
  independently placed computer or laptop equips it and suppresses that built-in
  accessory. `resolveWorkstations` shares the hand-contact contract with rendering.
  **Thematic sets get their OWN picker section** (kitchen, food & drink, and one
  per season: autumn, winter, spring). Seven seasonal pieces scattered alphabetically through a 130-item
  catalog are seven unrelated things; under one heading they read as a set and
  give someone a reason to redecorate. A section is also where `fridge` and
  `mug` finally landed — both had been sitting in "Storage" and "Decoration"
  because nothing better existed.
  **What "clean" means for a model** — the five silhouette rules, the height
  reference, the shared helpers and the standard face opacities all live in
  `docs/MODELS.md` now rather than being restated here.
  **Detail lives in the shared helpers first.** Nearly every piece is built
  from `IsoItemPrimitives.jsx`'s `TintedBox`, so its contact shading — a short dark band where each box
  meets whatever it stands on — gives the WHOLE catalog weight from one edit;
  without it a box looks pasted onto the floor rather than resting on it. Same
  reasoning for `SoftBox` (rounded horizontal upholstery), `PaddedPanel`
  (bowed upright cushions with real thickness), and `LeafCluster` (irregular
  organic canopies instead of stacked ellipses). Upholstered chairs/sofas now
  keep their timber frames and supports visible around those soft forms; do
  not turn them back into floor-to-back slabs that hide seated residents.
  The October 2026 reference pass also replaced the resident's layered-circle
  profile treatment with one continuous skull/jaw, while the front and side
  cheeks use uninterrupted curves into a softly rounded chin — straight jaw
  facets read as a triangle at room scale. Keep the visible neck, fitted
  garment necklines and smaller shaped palms. `docs/ART_REVIEW.md` is
  the short gap report and `docs/model-review/` holds the reviewed captures;
  the detailed contracts remain in `docs/MODELS.md` and
  `docs/MODELING_ROADMAP.md`. Existing geometry helpers include `RugGround`
  (ground + inset lighter field, so the border is an
  AREA and not a hairline), `Fringe` (strands expressed in grid space, so they
  land at the right screen angle for free) and `Planks` (seams across a
  tabletop — a bare slab reads as flat-pack). Reach for a per-sprite fix only
  when the shared one can't say it. To judge the catalog, render every sprite
  into one labelled contact sheet rather than hunting item by item through
  rooms: that is how five rugs were found to be untextured solid diamonds
  while the two newest ones were properly woven.
  **`clampIsoPlacement` is bounds-only and never consults the mask** — that's
  by design (drags stop at the shape's edge; validation relocates on load),
  but it means anything CREATING a placement has to check the floor itself.
  `newIsoPlacement` runs `footprintFree` and falls back to `findFreeSpot`,
  returning `null` when the drawn shape genuinely has no room: it used to
  spawn at the room centre, which in a courtyard/donut layout is the hole, so
  the new item floated over void and then refused every drag (the engine won't
  move a footprint onto void) until a reload silently rehomed it.
  The Room panel's furniture list and preset buttons both render REAL sprites
  (`IsoItemPreview` / `IsoPresetPreview`), sizing themselves via `getBBox`
  rather than a shared viewBox, and the preset thumbnails apply `seatFor` so
  residents sit where they'll actually sit. The list is **sectioned by
  `ISO_ITEM_GROUPS`** (seating / tables / storage / rugs / light / plants /
  decoration / tech / architecture / wall / kitchen / food & drink / autumn /
  outdoors / living things) — at 100+ entries a flat grid stopped being
  browsable. Plants earned their own section
  once there were a dozen of them; before that they were swamping "Decoration",
  which is where anything unclassified had been landing. Grouping lives beside the catalog rather than as a `group:`
  field per entry, and a test asserts every key appears in exactly ONE section:
  the picker is the only way to add an item, so a key missing from the sections
  is furniture that exists and can never be placed. A section whose every item
  is wall decor renders nothing outdoors rather than leaving a bare heading.
  **`env` is duplicated across two languages** — `ISO_ENVS` here and
  `ISO_ENVS` in `backend/routes/room_profile.py` — and has drifted once already: `cafe`,
  `library` and `terrace` were added to the frontend only, so PUT `/api/room`
  400'd for the three presets that use them and those rooms lived solely in
  the localStorage mirror, toasting "couldn't save" on every change. Adding an
  environment means editing BOTH; `test_room.py` parses this file's `ISO_ENVS`
  block and fails if the backend doesn't accept every key it finds.
  **Architecture: openings are RECESSES, not holes.** `archway`, `doorway` and
  `bigwindow` are ordinary wall items (`wall: true`, so `rot` picks the wall
  and clamping glues them to it) drawn in the same `skewY(SKEW)` space as a
  picture frame. They are deliberately NOT punched through the wall geometry:
  a real hole would show the sky behind an interior wall, which is wrong,
  whereas a dark reveal with a sliver of lit floor beyond reads as another room
  and costs one sprite. A room of nothing but flat walls reads as a box — the
  reference art always gives the eye somewhere to look through.
  **Depth in an opening comes from TWO rings, not one.** Each of the three
  draws an outer moulding and a second frame stepped in from it, so the glass
  or the dark reveal sits INSIDE the wall; with a single ring they read as a
  shape cut out with scissors. The same pass gave the arch a keystone and a
  threshold, the door an architrave standing proud of the wall plus panels
  with a light top edge and a dark bottom one (a flat dark rectangle is a
  sticker; the two edges make it a recess), and the window a sill with a
  return and a transom.
  `stairs`, `railing` and `pillar` are architecture that stands ON the floor
  rather than hanging on a wall, so they're ordinary placements. The stair is
  a **solid stepped mass** — every tread is a box running from the floor up to
  its own height, so each nearer step overlaps the base of the one behind it;
  built as slabs floating at their tread height you see daylight under the
  flight. It climbs AWAY from the camera (the first version ascended toward
  the viewer, which left the head of the flight hanging in mid-room), and it
  is six steps rather than a full storey's eight, because at wall height it
  swallowed whatever stood behind it. Where it goes at the top is deliberately
  not modelled: a real upper floor means giving every placement a level, and
  the depth sort and drag engine would both have to learn about height.
  **Light is cast by the SCENE, not by each sprite.** A catalog entry declares
  `glow: [radius, strength]` and IsoRoom draws one warm pool per light source
  on the floor, clipped to it, under the furniture — so a new lamp needs one
  field, not artwork, and every source dims together via `ISO_TIME.glow` (1 at
  night, 0.7 at sunset, 0.25 by day). Five sprites used to draw their own pool:
  they doubled up with this pass and, worse, stayed at full brightness at noon,
  which is what made them read as stickers rather than light. Don't add a
  `lampPool` ellipse to a sprite — add the field.
  **The pools also MOVE, and how is a second field.** `flicker: true` (flames:
  fireplace, candle, candelabra, jack-o'-lantern, sconce, garden lantern) casts
  `pool-flicker` — uneven keyframe stops and a slight scale wobble, so it guts
  and recovers; everything else gets the near-invisible `pool-breathe`. They
  were static, which left a candle's dancing flame sitting over a dead circle
  of light. The pool's real opacity (`strength × ISO_TIME.glow`) stays on a
  WRAPPER `<g>` with the animation on the child ellipse: keyframes animate
  opacity absolutely, so animating the same element would override the
  daylight dimming and put lamplight back at full strength at noon.
  **Surfaces carry a MATERIAL, not just a colour.** Each env names a
  `floorStyle` (`boards` / `tiles` / `stone` / `grass`) that `FloorSurface`
  draws over the colour gradient, inside the same floor clip: planks with
  staggered brick-bond end joints, half-tile tiling, per-tile flagstones whose
  joints wander by tile index, mown stripes. Walls get one panel seam per tile
  plus a skirting band and a picture rail. It is all `<line>`/`<polygon>` in
  GRID space — `project()` puts it on the right plane for free — and every
  value is derived from the tile index, never `Math.random`, because the scene
  re-renders and a reshuffling floor would crawl. This was the biggest gap
  against the reference art: the floor is the largest surface on screen and a
  flat gradient reads as a coloured plane. **The tile grid is now an edit-mode
  aid only** — out of edit mode the grain speaks for itself and the grid just
  muddied it.
  **Reshaping deletes, and deletion must be announced**: `setIsoSize`,
  `setIsoEnv` and `setIsoTile` all re-run `validateIsoLayout`, which drops wall
  decor where there's no wall and anything it can't find floor for. That's
  correct, but it used to happen in silence — furniture you owned vanished with
  no word, which reads as data loss rather than as a consequence of the action.
  They now compare placement counts and `showToast` the difference, same rule
  as the item cap.
  **The isometric game uses authored GLB furniture with customized SVG actors.**
  All 182 furniture/prop keys render through one shared, demand-driven Three.js
  renderer; transparent images enter the existing SVG scene and depth order.
  `prototypes/furniture/src/models/` owns construction and exported assets;
  `catalogRenderer.js` owns rendering and `catalogImageCache.js` owns image leases.
  Default pieces load their GLB; resized furniture uses the same shared builders.
  Characters and pets retain their parametric SVGs for wardrobe, body sliders,
  growth and animated poses. Earlier SVG furniture remains an explicit loading/
  graphics-failure fallback. See [the integration contract](../docs/ROOM_MODEL_INTEGRATION.md)
  and [authoring approach](../docs/CATALOG_3D_APPROACH.md). The old Kenney raster
  evaluation is historical, not a restriction on the current renderer.
  Actor shading stays subtle beside the furniture and uses instance-scoped
  gradients, never SVG blur filters under animation.
  **Rotation** retains saved `rot` values 0–3. Odd turns transpose the grid
  footprint; the rear pair uses actual rear GLB geometry. Ground furniture has
  four facings; wall mounts and customized SVG actors retain two. `normalizeRot`
  enforces that vocabulary. `catalogProjection.js` and `furnitureFacing.js` own
  the matching transform/direction contract; fallback sprites use mirrored front
  and authored back views. `rot` is omitted at zero and bounded by the backend.
  Decorate is a draft session: Save confirms both layouts and their mirrors; Cancel
  restores the entry snapshot. Each isometric item is held until Place confirms it or item Cancel restores it.
  Move, turn and resize may preview an intersection; Place creates one undo step.
  Room Save refuses held items. Placement and final Save share the intersection rule in `lib/isoRoom.js`: new
  solid overlaps cannot be committed, while intentional surface/rug layering remains.
  Floor-edge turns may relocate onto clear floor. Supported equipment and chair
  occupants travel with their support; shared-rug sitters retain separate local
  positions and render at their chosen spots rather than the rug's centre.
  **Wall items** (`wall: true` — frame, wallshelf, mirror): sprites are drawn
  for the RIGHT wall inside a `skewY(+26.565°)` group (that angle is
  `atan(TILE_H / TILE_W)`); `rot` picks the wall (0 = right, pinned `gy: 0`;
  1 = left, pinned `gx: 0` via the same mirror trick) and clamping glues them
  there — dragging slides along the wall, ⟳ hops walls. They paint first
  (layer −2), behind even rugs.
  **Hit-testing is painted-pixels + the
  footprint diamond only** — a bounding-box grab target lets tall items (the
  floor-lamp pole) blanket everything behind them (found the hard way).
  Persistence: `room_config` now stores `{"placements": [...], "iso": {...}}`;
  GET still understands the legacy bare-list shape; the backend's
  `_clean_layout` accepts integer `rot` values 0–3, rejects booleans, and omits 0.
  `IsoRoom` re-declares the
  `lampPool`/`lampCone` gradient ids — RoomPanel previews reference them
  document-wide and only one scene is ever mounted. Built-in wall decor (the
  window, string lights) only renders when the wall is long enough.
- **The cottage scene** in `Cottage.jsx` is hand-authored flat 2D SVG (no image
  assets, no isometric projection) — a desk by a window plus a separate seating
  area. It takes `setting`, `weather` (matches `WeatherOverlay`) and
  `timeOfDay` (`night`/`sunset`/`day`, swaps the sky
  gradient/building colors/sun-or-moon position/lamp prominence via `TIME_PRESETS`).
  Remember SVG quirks: `skewY()` takes only an angle; use `rotate(angle cx cy)`
  for centered rotation.

## Adding things

- **New API endpoint**: add the route to the relevant domain blueprint under
  `routes/` (`auth`, `tasks`, `calendar`, `sessions`, `social`, `chat`, or
  `room_profile`) and
  use `@require_auth` for authed routes. Then add a method in `services/api.js`, then
  consume it via an action in `store.jsx`.
- **New model field**: edit `models.py`, update the relevant `to_dict()`, then
  **generate a migration** — do not just delete the DB:

  ```bash
  cd backend
  set FLASK_APP=app.py          # PowerShell: $env:FLASK_APP="app.py"
  flask db migrate -m "add task.notes"   # writes migrations/versions/xxxx_*.py
  flask db upgrade                       # apply locally (startup does this too)
  ```

  Read the generated file before committing — autogenerate is a good first
  draft, not gospel (it misses renames, and can't infer a sensible default for
  a new NOT NULL column on existing rows). Two traps hit for real: (1) a new
  NOT NULL column needs an explicit `server_default`; (2) **add each column in
  its own `batch_alter_table` block** — two `add_column`s in one block work on
  a normal upgrade but die with a column-ordering cycle when the batch
  recreates the table on a legacy-adopted DB (the schema tests catch this).
  When a migration adds a column, also drop it in
  `tests/test_schema.py::make_pre_migrations`, which rewinds a fresh DB into a
  true baseline-era install. Migrations are the **single source
  of truth** for the schema: there is no `create_all()` fallback, so a model
  change without a migration will break on a fresh DB immediately — which is
  the point (better than silently diverging from what shipped users have).
- **New panel**: create `components/XxxPanel.jsx`, register its loader and
  metadata in `App.jsx`, and add its item to `Dock.jsx`. Panels are `React.lazy` — each is its own
  chunk behind a dock click, and `App` renders them inside one `<Suspense>`.
  Keep new ones lazy; an eager import pulls the panel back into the entry
  bundle.

## Gotchas

- Deleting `backend/tasknook.db` is the dev "reset" — it's rebuilt by running
  the migrations and reseeded. It is gitignored; never commit it. **This is a
  dev-only move**: a shipped user's DB lives in `%LOCALAPPDATA%\TaskNook\` and
  holds real data, which is exactly why schema changes go through Alembic.
- **Schema is managed by Alembic** (`backend/migrations/`, wired up in
  `backend/schema.py`). `init_schema()` runs on every startup and handles three
  cases: a fresh DB (runs migrations from zero), a *legacy* pre-migrations DB
  (has tables but no `alembic_version` → stamped at `0001_baseline` rather than
  replaying history against existing tables), and an up-to-date DB (a cheap
  no-op). It backs the SQLite file up (keeping the newest 3) before applying
  anything. `Migrate(..., render_as_batch=True)` is **required** — SQLite can't
  `ALTER`/`DROP` columns in place, so Alembic rebuilds the table instead.
- `node_modules/`, `frontend/dist/`, and `__pycache__/` are gitignored — keep them
  out of commits.
- Vite proxies `/api` to `:5000` in dev (see `vite.config.js`), so the frontend
  always uses **relative** `/api/...` URLs — don't hardcode `http://localhost:5000`.
- **Never unmount (or `display:none`) chrome that carries `.intro-chrome`** —
  remounting replays its boot animation: 2.1s of invisible UI before the fade
  begins (timed to the opening picture-frame push-in — the boot shows the
  room as a framed picture hanging on the night sky, holds a beat, then the
  camera pushes through the frame; the frame bands live inside App.jsx's
  scene-scaling wrapper, sized to land exactly offscreen at scale 1, and
  unmount on completion). To hide such chrome temporarily (the HUD cards +
  signature step aside during room decorating), toggle `visibility` on a
  wrapper: it removes the element from hit-testing without restarting
  animations.
  **Settings → HUD elements** (`hooks/useAppearanceSettings.js`'s
  `hudVisibility`, persisted as
  `tasknook.hudVisibility`) reuses the exact same convention for a second,
  user-driven reason to hide the same cards: Session/Timer, To-do list and the
  music bar each get "on"/"faded"/"hidden" via `App.jsx`'s `hudWrapClass`
  (faded stays interactive — only "hidden" drops `visibility`). The clock
  (inside `TopBar`, not its own component) is the one exception — it carries
  no persistent state or `.intro-chrome` of its own, so its "hidden" state
  conditionally un-renders instead, letting the bottom-right cluster reflow
  without a gap. "Chat" doesn't map to a persistent surface (TaskNook's chat
  lives inside the Friends drawer, not a standalone window), so that toggle
  instead fades/hides the unread-count badges in `FriendsPanel.jsx` — a
  Do-Not-Disturb for the red dot, not a way to hide the thread list.
  Widget mode keeps one `HudFocusCard` mounted outside the hidden scene
  region. Its normal HUD skips the boot animation after a widget visit;
  switching faces must never introduce another timer or entrance delay.

- **CSS animation classes must not share an element with an SVG `transform`
  attribute** — the animation's `transform` property overrides the attribute
  entirely (the desk plant's foliage once dropped 16px into its pot this way).
  Put the attribute transform on a wrapper `<g>` and animate the child.
- Demo seeding only runs when the `luna` user is absent, so it's safe across
  restarts.
- Seeding tolerates `OperationalError` (schema behind models) with a printed
  warning instead of crashing. That's deliberate: `flask db migrate` imports
  the app to autogenerate a revision, at which exact moment the models are
  legitimately ahead of the DB. A *forgotten* migration is still caught — by
  CI's `flask db check`, and by any data endpoint failing loudly.

## Validating changes

- Frontend: `cd frontend && npm run lint` (ESLint — just core recommended +
  the two battle-tested react-hooks rules; the plugin's compiler-era extras
  are deliberately off), `npm test` (Vitest), then `npm run build` for a full
  parse check. CI runs all three.
  Tests are in two flavours. **Pure logic** (ordering algorithms, the palette
  ramp incl. the dark-floor legibility guarantee, iso geometry/validation,
  local-date formatting) runs in the default `node` environment — keep it
  fast. **Component tests** opt into jsdom per file with a
  `// @vitest-environment jsdom` docblock on line 1 and use
  `@testing-library/react` (call `cleanup()` in `afterEach` — `globals` is
  off, so RTL's automatic cleanup isn't registered). They cover the two
  classes of bug that actually shipped here: hook-order crashes
  (`RoomTintPicker.test.jsx`) and sprites/catalog drifting apart
  (`IsoItems.test.jsx` renders every catalog entry in both orientations).
- Backend: `cd backend && python -m pytest tests -q` — the schema/upgrade
  guarantees (`test_schema.py`), the room layout contract (`test_room.py`),
  task groups + routines (`test_tasks.py`), chat threads (`test_chat.py`:
  membership, one-to-one idempotence, unread, and the sender seam), and the
  rest of the API (`test_api.py`: auth, the two time windows in `/api/stats`,
  sessions, reorder, friend-graph symmetry, and the JSON error/404 contract).
  `pip install -r requirements-dev.txt` first.
  Two things to remember when adding tests here: **demo seeding has already
  run** (the 4 cottage-dwellers own tasks, sessions and friendships, and every
  new account is auto-friended with them), so scope assertions to your own
  user rather than counting rows globally; and Flask locks its routing table
  after the first request, so a test that registers a route must do so before
  touching `client`.
- **Schema drift**: `flask db check` reports "new upgrade operations" whenever
  `models.py` has changes with no matching migration. CI runs it.
- **The packaged app**: `npm run build` and `import app` can BOTH pass while
  `TaskNook.exe` is completely broken — the backend ships as loose data, so a
  missing `--hidden-import` only fails at runtime, silently (`--windowed` has
  no console). The only real check is running the artifact:
  `set TASKNOOK_SELFTEST=1 && TaskNook.exe` → exit code 0. CI does this on
  pull requests and main-branch pushes (`.github/workflows/ci.yml`).
- Component tests cover interaction and rendering contracts. Verify visual
  changes in the running app as well; tests cannot approve artwork or layout.


## Agent engineering workflow

For substantive feature, bug-fix or refactor work, read
[the engineering skill](skills/tasknook-engineering/SKILL.md).
Trace/reproduce the behavior, implement, apply
[structural self-review](skills/tasknook-thermonuclear-review/SKILL.md)
to the actual diff, fix supported issues within the requested scope, then
[verify](skills/tasknook-verify/SKILL.md). Review design changes again;
failed checks return to investigation. Reuse valid evidence for unchanged code
and skip this loop for documentation-only or trivial cosmetic changes.
Standalone review requests remain report-only. These project adapters use the separately installed shared toolkit;
the tested toolkit revision and setup commands are documented
in [the skill guide](SKILLS.md). Repository/user rules take precedence
over upstream model-provider, delegation, rebasing and commit examples.
