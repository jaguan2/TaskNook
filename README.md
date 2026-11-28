# TaskNook

> A cozy, full-stack task tracker inspired by the game **Virtual Cottage**.

Settle into a little isometric room of your own, queue up your tasks, and start
a focus block with lofi beats and rain, snow, or a full storm outside. Decorate
the place, draw your own floor plan, and let someone live there. Switch the
scene between night, sunset, and day — or let TaskNook check the real weather
where you are and match it automatically. Build a study habit with challenges,
profile levels and a calendar of your focus history, or settle into a common
place with simulated neighbours.

![An isometric study — someone sitting at a desk under the window with a mug beside them, an easel in the corner, a cat asleep on the rug, with a focus timer and to-do list overlaid](docs/preview.png)

> More of it: **[screenshots](docs/screenshots)** — every room preset, the
> weather modes, visiting a friend, and the panels.

> **Just want to use it?** Download **[TaskNook.exe](https://github.com/jaguan2/TaskNook/releases/latest/download/TaskNook.exe)** and
> double-click it — that's the whole app in one file, no Python or Node needed.
> (macOS: clone the repo and run **`TaskNook.command`**.)

---

## Contents

- [Quick start](#quick-start)
- [Run as a desktop app](#run-as-a-desktop-app)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Documentation](docs/README.md)

---

## Quick start

**Prerequisites:** Python 3.10+ and Node 18+.

Run the backend and frontend in two terminals:

**1. Backend** — the Flask REST API on `http://localhost:5000`

```bash
cd backend
pip install -r requirements.txt
python app.py
```

**2. Frontend** — the Vite dev server on `http://localhost:5173`

```bash
cd frontend
npm install
npm run dev
```

Then open **http://localhost:5173** and you're in.

---

## Run as a desktop app

TaskNook can also run as a **native desktop application** — its own window, no
browser tab. It boots the Flask server locally and opens it in an OS window
(via [pywebview](https://pywebview.flowrl.com/); Windows uses the built-in
WebView2 runtime, macOS uses WebKit).

**One-click launch:**

| Platform | File | Notes |
|---|---|---|
| Windows | **[TaskNook.exe](https://github.com/jaguan2/TaskNook/releases/latest/download/TaskNook.exe)** | Standalone — Python, the server and the app are all bundled inside. Nothing to install. |
| macOS | **`TaskNook.command`** | Needs Python + Node. First time: `chmod +x TaskNook.command`. |
| Linux | `TaskNook.command` | Also needs system WebKit, e.g. `sudo apt install python3-gi gir1.2-webkit2-4.1`. Without it, TaskNook falls back to opening in your browser. |

On Windows, your tasks and settings live in `%LOCALAPPDATA%\TaskNook\`, so
they survive closing the app and updating the exe. Other platforms use the
local data directory selected by `desktop.py`.

**Or run it manually:**

```bash
# one-time setup
cd frontend && npm install && npm run build && cd ..
pip install -r requirements-desktop.txt

# launch the native window
python desktop.py
```

<details>
<summary><b>Package it into a single <code>TaskNook.exe</code> (optional, Windows)</b></summary>

<br>

Bundle everything — Python, the server, and the built SPA — into one
double-clickable executable with [PyInstaller](https://pyinstaller.org/).

**Easiest:** run `build-exe.bat` from the repo root. It builds the frontend,
installs `requirements-desktop-build.txt`, and packages `desktop.py`
into **`TaskNook.exe`** at the repo root (one file, no console window),
replacing the existing one.

It overwrites **`TaskNook.exe` at the repo root**, an ignored local build output.
Public downloads live in [GitHub Releases](https://github.com/jaguan2/TaskNook/releases). Your
tasks live in `%LOCALAPPDATA%\TaskNook\tasknook.db`, never inside the
read-only bundle, so replacing the exe never touches your data.

**Update notifications:** packaged builds check the latest GitHub Release for a newer
build in the background on every launch, then every six hours while open.
Startup checks run even if the previous launch checked recently.
An available update offers to open the executable download in your browser.
Close TaskNook, replace the old executable with the downloaded one, and reopen
it; tasks and settings stay in `%LOCALAPPDATA%\TaskNook`. Cancelling keeps the
app running and postpones the next reminder for a day. Offline checks quietly
retry later. This is a download reminder, not an automatic installer.
Existing builds using the old repository download need one manual download
from Releases to switch to the new update feed.

**Publishing an update:** commit and push source changes to `main`. GitHub Actions
builds and verifies the Windows executable, runs its isolated startup self-test,
and publishes `TaskNook.exe` plus its matching `desktop-update.json` as a new
Release only after all CI jobs pass. The download link above always follows the
latest stable Release. Pull requests retain a test build as an Actions artifact
but never publish. You can also rerun CI manually on `main`. The workflow uses
GitHub's built-in token; no personal token is required. Until the first successful
release run, the new download link will not have an asset to serve.

Do not commit local build outputs. Release publication creates a tag pointing to
the exact source commit and uploads both assets before making the Release public.
For local development builds, `TASKNOOK_UPDATE_CHANNEL=dev` selects an optional
manually maintained `desktop-dev` prerelease feed; CI publishes stable `main`
builds only. The default stays `main` even from a development branch.
Set `TASKNOOK_NO_UPDATE_CHECK=1` when launching
to disable checks. Source launches and `TASKNOOK_SELFTEST` never check online.

> **The PyInstaller flags in `scripts/desktop_package.py` are the authoritative list — read
> them there rather than copying them here** (this README has drifted from
> them twice already). They aren't optional decoration:
>
> `backend/` and `frontend/dist` ship as **loose data files**, not analyzed as
> source — `desktop.py` adds `backend/` to `sys.path` and imports `app.py` at
> runtime, exactly as it does unfrozen. So PyInstaller's analyzer never sees
> anything the backend imports, and each one needs an explicit
> `--hidden-import` / `--collect-all`. Miss one and the exe fails **only at
> runtime, silently** — `--windowed` has no console to print the traceback to.
>
> The backend is bundled file-by-file rather than as a whole folder, so your
> local `tasknook.db` and its backups can't be published inside the binary.
>
> After changing anything there, prove the artifact still works:
> `set TASKNOOK_SELFTEST=1 && TaskNook.exe` → exit code must be `0`. CI runs
> this for pull requests and main-branch pushes for exactly this reason.

</details>

---

## Features

| Feature | What it does |
|---|---|
| **Cozy desk scene** | A hand-built flat SVG scene — a desk by a rainy window — with an open laptop, desk lamp and string lights that dim and brighten with the time of day. Opening the app pulls back from a peek through the window. |
| **Tasks, groups & routines** | Add tasks with a duration & priority, check them off, and drag to reorder — organised under named groups right in the on-screen to-do list. Mark a task ↻ as a daily routine and it un-checks itself each morning. |
| **Ordering algorithms** | Keep your manual order or sort by duration, priority, deadline or a saved shuffle *(see below)*. |
| **Focus timer, Pomodoro & stopwatch** | Always on screen as a cozy HUD: a compact transport-style timer card top-left (durations, Pomodoro plan and mode tucked behind ⚙, −1:00/+1:00 nudges mid-session), to-do list top-right, and a collapsible side menu so the scene can breathe. Focus blocks (15 / 25 / 45 / 60 min); switch on Pomodoro mode for automatic focus → break rounds, or switch to **stopwatch** to count up open-ended — finished time is logged either way. Quick-add tasks right from the HUD. |
| **Daily goal & streak** | Set a daily focus target (1–4h) and watch the goal ring fill; every goal-met day extends your streak. The essentials sit right under the timer. |
| **Calendar** | Schedule tasks and appointments, see completed tasks and focus sessions by day, and compare your weekly focus history. |
| **Challenges** | Three daily prompts vary across studying, tasks and social activities. Replace a prompt that doesn't fit, or write a personal goal with manual or automatic progress. Personal goals can reset daily or continue across days. Progress persists on this device; completing a goal earns profile XP. |
| **Profile levels** | Saved study time, completed challenges, NPC interactions and daily check-in streaks earn XP. Levels start at 100 XP and each next level needs 50 more. See your level, XP bar and login streak in Profile. |
| **Progress** | List completion and daily focus goals live in Tasks; the calendar shows focus history, daily breakdowns and weekly summaries. |
| **Music** | Built-in lofi YouTube stations, or paste any YouTube or Spotify link (playlist/album/track/show/episode) to play your own — controlled from a little transport bar at the bottom of the screen (play/pause, skip tracks in a playlist, a seek bar with the current song's title, volume) that keeps playing whatever panels you close. Click the song title to open it on YouTube or Spotify, and fold the whole bar away to a single pill when you want a clear view — the music plays on. |
| **Ambient sound mixer** | Rain, storm, snow, wind, a crackling fireplace, café sounds and page turns — procedurally generated with the Web Audio API and fully offline. Layer channels with separate volumes. Weather scenes set the visuals only, so a rainy window can stay silent. |
| **Day / sunset / night** | Switch the scene's lighting — sky color, city lights, and a sun or moon — to match the mood you want. The whole backdrop joins in: twinkling stars and a glowing moon at night, a warm sun by day, and drifting clouds on cloudy days (storm-dark when it pours). |
| **Real weather** | A built-in weather panel shows the actual current conditions where you are (via [Open-Meteo](https://open-meteo.com/), free & keyless) — geolocation first, manual city search as a fallback. "Match my real weather" auto-syncs the ambience and time of day to reality. |
| **Classic cottage** | An alternative flat SVG desk scene with freeform decoration, recolourable furniture and city, woodland or seaside window views. Start from Cozy lounge, Classic study, Greenhouse, Library, Night owl, Woodland nook or Seaside studio. Select decorations to nudge with arrow keys, duplicate their colours or remove them with confirmation. Its layout is saved separately from the isometric home. |
| **Isometric room** | The default scene renders 179 standalone GLB furniture/prop models on a dimetric grid, with the existing customized SVG characters and pets. Zoom, pan and recenter; paint a custom floor plan, resize it from 3×3 to 48×48, and arrange furniture with half-tile snapping and supported rotations. The catalog has 184 entries across 18 groups, with tabletop stacking, wall decorations, recolouring and seasonal pieces. Choose an indoor room, café, library, terrace or garden. Compact presets include Loft, Shared home, Cozy study, Cozy cabin, Holiday hearth, Reading room, Study studio, Corner café, Plant shop, Terrace, Secret garden, seasonal yards, Poolside and an empty room. |
| **Character & residents** | Customize your character's body, face, hair, clothing and accessories, or start from one of twelve complete looks, including Cabin weekend, Snow day and Winter reader. Save up to twelve named outfits on your device and reapply them while preserving your skin tone. People stay where you settle them: carry them onto a chair, soft ground or a clear floor spot. Seated focus and break poses follow activity; pets provide the wandering motion. |
| **Timer widget** | On Windows, Widget Mode becomes a borderless 340×300 timer. Drag its header to move it; expand or press Escape to return to your room with the timer intact. The desktop Always On Top toggle keeps it above other windows. Browser mode offers the compact timer inside the page. |
| **Pets that live here** | A cat, a dog and a rabbit that wander the room on their own, pick their way around the furniture, and curl up asleep when they find a rug, a blanket or a pet bed. |
| **Friends & chat** | Local simulated neighbours have daily activity, productivity, chat choices and friendship levels. Visit their rooms or receive drop-ins at home. The local account starts with four demo friends; these are NPCs, not other installations. |
| **Common places** | Join Common Cottage, Willow Pond or the Grand Library, each with authored furniture and multiple floor heights. Cottage and Pond have six seats with three NPC neighbours; the Grand Library has thirty-six seats with twelve neighbours across its reading tables and gallery. Choose an open seat. Common places have fixed decoration and leave your home layout unchanged. |
| **Languages** | Switch the interface, room catalog and simulated dialogue between English, Spanish, Simplified Chinese, Japanese and Korean from Settings. The choice persists on the device; user-written tasks and saved names stay as entered. |

**Ordering algorithms:**

- **My order** — manual drag-and-drop
- **Quick wins first** — shortest duration first
- **Deep work first** — longest first
- **Ebb & flow** — alternating short/long to pace yourself
- **Priority** — high-priority tasks rise to the top
- **Due soon** — nearest deadlines first
- **Random** — keep a shuffled order; click again to reshuffle

**Roadmap** (not built yet, in no particular order):

- **Multiplayer study rooms** — focus alongside friends in a shared cottage. Big one: TaskNook is currently a fully local single-user app, so this needs a real server story first.

---

## Tech stack

| Layer | Tech |
|---|---|
| **Frontend** | React 18 + Vite · Tailwind CSS · Framer Motion |
| **Backend** | Flask + Flask-SQLAlchemy (SQLite) · Alembic migrations (Flask-Migrate) · token auth · REST API |
| **Tests/CI** | Vitest (frontend) · pytest (backend) · GitHub Actions — including a smoke test that boots the real `.exe` |
| **Optional online services** | [Open-Meteo](https://open-meteo.com/) for real weather, YouTube/Spotify for streamed music, and GitHub for desktop update checks. Tasks, rooms, NPC interactions, challenges and generated ambience run locally. |

The frontend is fully decoupled — it talks to the backend purely over the REST
API under `/api`. In development, Vite proxies `/api` to Flask automatically.

---

## Project structure

Windows downloads live in GitHub Releases; source launchers live at the repo root.
The source lives in `backend/` + `frontend/`.

```
TaskNook/
├── TaskNook.exe              # Ignored local build; public download in Releases
├── TaskNook.command          # macOS/Linux one-click launcher (needs Python + Node)
├── build-exe.bat             # Rebuilds TaskNook.exe from source
├── desktop.py                # Native-window launcher (pywebview + waitress)
├── requirements-desktop.txt  # Desktop-app Python deps (pulls in backend deps too)
├── README.md
├── AGENTS.md                 # Agent-tool discovery pointer
├── CLAUDE.md                 # Claude-tool discovery pointer
├── .agents/
│   ├── README.md             # Canonical contributor and assistant guidance
│   ├── SKILLS.md             # Installed workflow sources and maintenance guide
│   └── skills/               # TaskNook engineering and review workflows
├── docs/
│   ├── README.md             # Current guides and historical review index
│   ├── CHANGELOG.md          # Dated project history
│   ├── screenshots/          # App screenshots and model closeups
│   └── preview.png           # The screenshot at the top of this README
│
├── backend/                  # Flask REST API (SQLite, fully local)
│   ├── app.py                # App factory, shared policies, seeding, static serving
│   ├── routes/               # API blueprints
│   │   ├── auth.py, tasks.py, calendar.py       # Account and planning APIs
│   │   ├── sessions.py, social.py               # Productivity and friends APIs
│   │   ├── chat.py           # Chat threads, messages and unread state
│   │   └── room_profile.py   # Room/profile routes + payload validation
│   ├── request_validation.py # Shared request-value validation
│   ├── models.py             # Users, tasks, focus sessions, tokens, chats, calendar events
│   ├── schema.py             # Startup migration + pre-upgrade backup lifecycle
│   ├── migrations/           # Alembic history — the source of truth for the schema
│   ├── tests/                # pytest: the schema/upgrade guarantees
│   └── requirements.txt      # Backend Python deps
│
└── frontend/                 # React 18 + Vite single-page app
    ├── index.html
    ├── vite.config.js        # Dev server; proxies /api → Flask :5000
    ├── tailwind.config.js    # The cozy color palette
    └── src/
        ├── main.jsx          # Entry point
        ├── App.jsx           # Shell: scene, dock, panels, timer, intro animation
        ├── store.jsx         # Composes stable domain contexts and controllers
        ├── timer.jsx         # Separate timer provider and status context
        ├── index.css         # Tailwind layers, theme, shared scene motion
        ├── styles/           # Weather/runtime and focus-widget styles
        ├── hooks/            # Reusable React hooks + colocated tests
        ├── components/
        │   ├── Cottage.jsx, IsoRoom.jsx, CommonRoom.jsx  # Scene renderers
        │   ├── HudFocusCard.jsx, FocusWidget.jsx, HudTasks.jsx
        │   ├── TopBar.jsx, Dock.jsx, Drawer.jsx
        │   ├── TaskPanel, CalendarPanel, FriendsPanel, ChallengesPanel,
        │   │   MusicPanel, WeatherPanel, RoomPanel, ProfilePanel, SettingsPanel (.jsx)
        │   └── WeatherOverlay.jsx # Full-screen rain / snow / storm visuals
        ├── services/              # Browser and external-system boundaries
        │   ├── api.js             # Fetch wrapper (bearer-token auth)
        │   ├── storage.js         # Guarded browser-storage gateway
        │   ├── audio.js           # Procedural rain/snow/storm (Web Audio API)
        │   └── desktop.js         # Optional native desktop bridge
        └── lib/                   # Pure rules, parsing, geometry and catalogs
            ├── algorithms.js      # Task-ordering strategies (pure functions)
            ├── weather.js         # Open-Meteo real-weather client
            ├── isoCatalog.js, isoRoom.js, isoPresets.js   # Room vocabulary and geometry
            ├── commonRooms.js                             # Shared-room scene data
            ├── challenges.js, progression.js  # Challenge and profile-XP rules
            └── musicLink.js, youtube.js, spotify.js  # Music-link parsing
```

> Generated files live in `frontend/dist/`, `frontend/art-sheet/` and `build/`;
> PyInstaller also creates `TaskNook.spec`. These are gitignored. The shipping
> `TaskNook.exe` and its matching `desktop-update.json` are also ignored; CI publishes them as Release assets.

---

<div align="center">

Made cozy, with lofi playing in the background.

</div>
