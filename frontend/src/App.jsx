import DecorateToolbar from './components/DecorateToolbar';
import { lazy, Suspense, useEffect, useState } from "react";
import { CatalogModelStatus } from './components/IsoCatalogModel';
import RoomLoadingScreen from './components/RoomLoadingScreen';
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, X } from "lucide-react";
import {
  useProfileStore,
  useRoomStore,
  useSettingsStore,
  useSocialStore,
  useSystemStore,
  useWeatherStore,
} from "./store";
import { useTimerStatus } from "./timer";
import { useReducedMotionPref } from "./lib/motion";
import { isTypingTarget } from "./lib/typing";
import { moodFor } from "./lib/profile";
import { derivePalette, PALETTE_VARS } from "./lib/palette";
import { useI18n } from "./i18n/I18nProvider";
import { hasDesktopWidgetApi, onDesktopApiReady, setDesktopWidgetMode } from "./services/desktop";
import ErrorBoundary from "./components/ErrorBoundary";
import CommonRoomChat from "./components/CommonRoomChat";
import { COMMON_PLACES } from "./lib/commonRooms";
import TopBar from "./components/TopBar";
import Dock from "./components/Dock";
import Drawer from "./components/Drawer";
import HudFocusCard from "./components/HudFocusCard";
import HudTasks from "./components/HudTasks";
import MusicDock from "./components/MusicDock";
import WeatherOverlay from "./components/WeatherOverlay";
import SkyOverlay from "./components/SkyOverlay";
// Scene engines are mutually exclusive. Loading only the active one keeps the
// large isometric sprite registry out of startup for classic-cottage users and
// keeps common-place architecture out of every home visit.
const Cottage = lazy(() => import("./components/Cottage"));
const IsoRoom = lazy(() => import("./components/IsoRoom"));
const CommonRoom = lazy(() => import("./components/CommonRoomEntry"));

// Panels are lazy: all of them shipped in the first chunk even though most
// sessions open one or two, and several are heavy (the calendar, the room
// browser). They live behind a dock click, so a chunk fetch is invisible.
// Rollup shares the room panel's sprite registry with the isometric scene, so
// whichever surface opens first fetches it once and the other reuses it.
const PANEL_LOADERS = {
  tasks: () => import("./components/TaskPanel"),
  calendar: () => import("./components/CalendarPanel"),
  friends: () => import("./components/FriendsPanel"),
  challenges: () => import("./components/ChallengesPanel"),
  music: () => import("./components/MusicPanel"),
  weather: () => import("./components/WeatherPanel"),
  room: () => import("./components/RoomPanel"),
  profile: () => import("./components/ProfilePanel"),
  settings: () => import("./components/SettingsPanel"),
};
const TaskPanel = lazy(PANEL_LOADERS.tasks);
const CalendarPanel = lazy(PANEL_LOADERS.calendar);
const FriendsPanel = lazy(PANEL_LOADERS.friends);
const ChallengesPanel = lazy(PANEL_LOADERS.challenges);
const MusicPanel = lazy(PANEL_LOADERS.music);
const WeatherPanel = lazy(PANEL_LOADERS.weather);
const RoomPanel = lazy(PANEL_LOADERS.room);
const SettingsPanel = lazy(PANEL_LOADERS.settings);
const ProfilePanel = lazy(PANEL_LOADERS.profile);
// A speculative load must stay invisible if a chunk is unavailable; the real
// lazy render still owns user-facing failure handling when the panel is opened.
const warmPanel = (key) => PANEL_LOADERS[key]?.().catch(() => undefined);

const PANELS = {
  // Tasks owns goals and list completion; Calendar owns focus history.
  tasks: { titleKey: "panel.tasks.title", subtitleKey: "panel.tasks.subtitle", Comp: TaskPanel },
  calendar: { titleKey: "panel.calendar.title", subtitleKey: "panel.calendar.subtitle", Comp: CalendarPanel },
  friends: { titleKey: "panel.friends.title", subtitleKey: "panel.friends.subtitle", Comp: FriendsPanel },
  challenges: { titleKey: "panel.challenges.title", subtitleKey: "panel.challenges.subtitle", Comp: ChallengesPanel },
  music: { titleKey: "panel.music.title", subtitleKey: "panel.music.subtitle", Comp: MusicPanel },
  weather: { titleKey: "panel.weather.title", subtitleKey: "panel.weather.subtitle", Comp: WeatherPanel },
  room: { titleKey: "panel.room.title", subtitleKey: "panel.room.subtitle", Comp: RoomPanel },
  profile: { titleKey: "panel.profile.title", subtitleKey: "panel.profile.subtitle", Comp: ProfilePanel },
  settings: { titleKey: "panel.settings.title", subtitleKey: "panel.settings.subtitle", Comp: SettingsPanel },
};

// "faded" stays interactive (a quieter HUD, not a hidden one); "hidden" and
// decorating both use `invisible` so the element also drops out of
// hit-testing, matching the pointer-events story the room-edit fade already
// relied on.
function hudWrapClass(hiddenByEdit, visMode) {
  if (hiddenByEdit || visMode === "hidden") return "transition-opacity duration-300 invisible opacity-0";
  if (visMode === "faded") return "transition-opacity duration-300 opacity-30";
  return "transition-opacity duration-300 opacity-100";
}

export default function App() {
  const { label, t } = useI18n();
  const {
    booting,
    bootError,
    toast,
    dismissToast,
    showToast,
    user,
  } = useSystemStore();
  const {
    weatherMode,
    timeOfDay,
  } = useWeatherStore();
  const {
    brightness,
    colorScheme,
    customColor,
    customSurface,
    backdropStyle,
    motionMode,
    hudVisibility,
    setHudVisibility,
    widgetMode,
    setWidgetMode,
    challengesEnabled = true,
  } = useSettingsStore();
  const {
    cottageView,
    roomPlacements,
    roomEditMode,
    setRoomEditMode, roomEditDirty, roomEditSaving, roomEditConflictIds, pendingIsoItemId, isoPlacementError, placeIsoItem, cancelIsoPlacement, saveRoomEdit, cancelRoomEdit,
    moveRoomItem,
    duplicateRoomItem,
    removeRoomItem,
    setRoomItemTint,
    isoPreview,
    lastIsoAddedId,
    moveIsoItem,
    removeIsoItem,
    rotateIsoItem,
    duplicateIsoItem, undoRoomEdit, redoRoomEdit, canUndoRoomEdit, canRedoRoomEdit,
    resizeIsoItem,
    setIsoItemTint,
    setIsoItemDecor,
    toggleIsoItem,
  } = useRoomStore();
  const { character } = useProfileStore();
  const {
    visiting,
    commonRoom,
    chooseCommonSeat,
    leaveVisit,
    moveVisitGuest,
    homeVisitors,
    homeScene,
    moveHomePersona,
    kickHomeVisitor,
    friendship,
    friends,
  } = useSocialStore();
  // The NARROW timer context: running/phase only. Reading the full one here
  // would re-render App — and with it the dock, the HUD and every open panel —
  // once a second, which is exactly what splitting the timer out avoided.
  const { running, phase } = useTimerStatus();
  // What your character is thinking. Derived from the STATUS hook, so it
  // changes on a real transition and never on a tick — the scene is memo'd and
  // a per-second prop change would redraw the whole room.
  const mood = moodFor({ running, phase });
  // Each entry is { key, pinned }. Pinned panels stay open when another dock
  // item is clicked instead of being replaced by it.
  const [openPanels, setOpenPanels] = useState([]);
  const [frontKey, setFrontKey] = useState(null);
  const [catalogRequest, setCatalogRequest] = useState(0);
  const [catalogState, setCatalogState] = useState({ query: "", group: null });
  useEffect(() => {
    if (!challengesEnabled) setOpenPanels(panels => panels.some(panel => panel.key === 'challenges')
      ? panels.filter(panel => panel.key !== 'challenges') : panels);
  }, [challengesEnabled]);
  // Resolved once here and threaded down: the setting wins over the OS
  // preference, and framer-motion's own hook only knows about the latter.
  const reduceMotion = useReducedMotionPref(motionMode);

  // The desktop bundle serves chunks from localhost, but loading and parsing a
  // panel only after its first click still feels like a dead button. Warm one
  // chunk at a time after first paint; pointer/focus warming below covers a
  // panel the user reaches before this quiet queue does.
  useEffect(() => {
    if (booting) return undefined;
    let cancelled = false;
    let timer;
    const keys = Object.keys(PANEL_LOADERS);
    const next = () => {
      if (cancelled || !keys.length) return;
      warmPanel(keys.shift())?.finally(() => {
        if (!cancelled) timer = setTimeout(next, 180);
      });
    };
    timer = setTimeout(next, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [booting]);
  // Continuously animating a dense SVG scene can monopolise WebView2's UI
  // thread on integrated/disabled GPUs. Large home AND visited rooms use the
  // calm static treatment automatically; smaller rooms keep all authored
  // motion unless the user's reduced-motion setting says otherwise.
  const activeIsoLayout = commonRoom ? null : visiting?.layout || (isoPreview ? homeScene.layout : null);
  const heavyScene =
    activeIsoLayout &&
    (activeIsoLayout.w * activeIsoLayout.d > 120 || activeIsoLayout.placements.length > 48);
  const sceneReduceMotion = reduceMotion || !!heavyScene;
  const commonSceneId = commonRoom?.sceneId;
  // The new 8% zoom is deliberately cheap enough for dense rooms; only an
  // explicit reduced-motion preference turns the entrance into a fade.
  const quietIntro = reduceMotion;

  // In the packaged app Widget Mode also changes the OS window itself. The
  // bridge arrives asynchronously, so apply immediately when available and
  // once more on `pywebviewready` for a persisted mode during startup. In a
  // browser this safely remains a compact in-page timer view.
  useEffect(() => {
    let cancelled = false;
    const apply = async () => {
      if (!hasDesktopWidgetApi()) return;
      const success = await setDesktopWidgetMode(widgetMode);
      if (!success && !cancelled) showToast("Could not change the desktop window. Your timer is still available.");
    };
    apply();
    const unsubscribe = onDesktopApiReady(apply);
    return () => { cancelled = true; unsubscribe(); };
  }, [widgetMode, showToast]);

  // data-theme lives on <html> (not this component's root) so the CSS
  // variables it swaps also reach <body>'s own themed background gradient.
  // For the "custom" scheme there's no CSS block — we derive the ramp from the
  // picked colour and set the variables inline (inline styles win over the
  // [data-theme] rules). Switching back to a preset removes them again.
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", colorScheme);
    root.setAttribute("data-backdrop", backdropStyle);
    if (colorScheme === "custom") {
      const vars = derivePalette(customColor, customSurface);
      Object.entries(vars).forEach(([name, value]) =>
        root.style.setProperty(name, value)
      );
    } else {
      PALETTE_VARS.forEach((name) => root.style.removeProperty(name));
    }
  }, [colorScheme, customColor, customSurface, backdropStyle]);

  const toggleDockPanel = (key) => {
    if (key === 'challenges' && !challengesEnabled) return;
    setOpenPanels((prev) => {
      const existing = prev.find((p) => p.key === key);
      if (existing) {
        if (existing.pinned) return prev; // pinned panels ignore dock re-clicks
        return prev.filter((p) => p.key !== key);
      }
      return [...prev.filter((p) => p.pinned), { key, pinned: false }];
    });
    setFrontKey(key);
  };
  const openFurnitureCatalog = () => {
    setCatalogRequest(value => value + 1);
    setOpenPanels(previous => previous.some(panel => panel.key === 'room') ? previous
      : [...previous.filter(panel => panel.pinned), { key: 'room', pinned: false }]);
    setFrontKey('room');
  };
  const closePanel = (key) => setOpenPanels((prev) => prev.filter((p) => p.key !== key));
  const togglePin = (key) =>
    setOpenPanels((prev) => prev.map((p) => (p.key === key ? { ...p, pinned: !p.pinned } : p)));

  // Escape leaves decorating mode first; otherwise it closes the front-most
  // unpinned panel.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      // Never yank a panel out from under someone mid-typing. Genuinely the same
      // guard as the iso room's Delete shortcut now — the two were separate
      // copies that disagreed, and the shorter one was the dangerous one.
      if (isTypingTarget(e.target)) return;
      // Widget Mode outranks everything else here — none of the states below
      // are even reachable while it's on (there's no scene, no dock, no
      // panels to escape out of), so this is the only exit that matters.
      if (widgetMode) {
        setWidgetMode(false);
        return;
      }
      // Leaving a friend's room outranks everything — you can't be
      // decorating while visiting, and closing panels from inside a visit
      // would strand you there with less UI.
      if (visiting || commonRoom) {
        leaveVisit();
        return;
      }
      if (roomEditMode) {
        setRoomEditMode(false);
        return;
      }
      setOpenPanels((prev) => {
        const closable = prev.filter((p) => !p.pinned);
        if (closable.length === 0) return prev;
        const target =
          closable.find((p) => p.key === frontKey) || closable[closable.length - 1];
        return prev.filter((p) => p.key !== target.key);
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [frontKey, roomEditMode, setRoomEditMode, visiting, commonRoom, leaveVisit, widgetMode, setWidgetMode]);

  // Arriving somewhere closes the drawers — you visited to SEE the room, and
  // the Friends panel would be covering half of it — and EXITS decorating.
  // The review caught the reachable path: the dock renders outside the
  // decorating visibility wrapper, so a visit could begin mid-edit, leaving
  // the HUD hidden all visit and two chips stacked on one spot.
  useEffect(() => {
    if (visiting || commonSceneId) {
      setOpenPanels([]);
      setFrontKey(null);
      setRoomEditMode(false);
    }
  }, [visiting, commonSceneId, setRoomEditMode]);

  if (booting) {
    return (
      <div className="grid h-full place-items-center text-petal">
        <div className="animate-float text-4xl">🏡</div>
      </div>
    );
  }

  // Bootstrap failed outright (backend unreachable) — say so instead of
  // rendering a silently empty cottage.
  if (bootError) {
    return (
      <div className="grid h-full place-items-center px-6 text-center text-petal">
        <div className="space-y-3">
          <div className="text-4xl">🌧️</div>
          <p className="text-sm font-semibold text-cream">
            TaskNook couldn't reach its backend.
          </p>
          <p className="text-xs text-petal/60">
            Your data is safe — start the server and try again.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="pill glass px-4 py-2 text-sm font-semibold text-glow shadow-soft hover:bg-white/10"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="tasknook-shell relative h-full w-full overflow-hidden"
      data-room-editing={roomEditMode ? "true" : "false"}
      // No identity filter: any non-none filter on the root forces the whole
      // app into one composited layer that re-rasterizes every paint.
      style={brightness === 1 ? undefined : { filter: `brightness(${brightness})` }}
    >
      {/* Widget Mode hides the scene, TopBar, Dock and drawers behind the
          same visibility convention as everything else — never unmounted,
          since HudFocusCard (kept OUTSIDE this wrapper, below) must stay
          mounted throughout: unmounting it would replay its .intro-chrome
          boot entrance on every single toggle, which is
          exactly the trap AGENTS.md's intro-chrome gotcha warns about. */}
      <div className={widgetMode ? "scene-paused pointer-events-none invisible opacity-0" : undefined}>
      {/* Sky first in the DOM = behind the scene: the room floats in front
          of the moon/stars/sun/clouds. */}
      <SkyOverlay weatherMode={weatherMode} timeOfDay={timeOfDay}
        solidBackdrop={backdropStyle === "solid"}
        showOrb={!commonSceneId || COMMON_PLACES[commonSceneId]?.kind === "garden"} />
      <WeatherOverlay mode={weatherMode} reduceMotion={reduceMotion} paused={widgetMode} />

      {/* Centerpiece cottage. A short, direct zoom establishes the room
          without the old picture-frame/window sequence or its long hold.
          Reduced-motion mode uses a fade only. */}
      <motion.div
        className="absolute inset-0 grid place-items-center"
        initial={quietIntro ? { opacity: 0 } : { scale: 0.92, opacity: 0 }}
        animate={quietIntro ? { opacity: 1 } : { scale: 1, opacity: 1 }}
        transition={
          quietIntro
            ? { duration: 0.35, ease: "easeOut" }
            : { duration: 0.75, ease: [0.22, 1, 0.36, 1] }
        }
      >
        {/* The scene gets its OWN boundary. It's the most failure-prone thing
            in the app (thousands of SVG nodes generated from editable layout
            data), and it's also the most disposable: if the room can't draw,
            the to-do list, the timer and the panels should all still work. */}
        <ErrorBoundary
          fallback={(error, retry) => (
            <div className="glass max-w-xs rounded-2xl px-5 py-4 text-center shadow-soft">
              <p className="text-sm font-semibold text-cream">
                The room couldn&apos;t be drawn 🌫️
              </p>
              <p className="mt-1 text-xs text-petal/60">
                Everything else still works — your layout is saved.
              </p>
              <button
                onClick={retry}
                title={String(error?.message || error)}
                className="pill mt-3 bg-white/10 px-4 py-1.5 text-xs font-semibold text-glow hover:bg-white/20"
              >
                Try again
              </button>
            </div>
          )}
        >
          <Suspense fallback={<RoomLoadingScreen
            roomName={commonRoom ? label('commonPlaces', commonRoom.sceneId, COMMON_PLACES[commonRoom.sceneId].label) : undefined}
            onCancel={commonRoom || visiting ? leaveVisit : undefined} />}>
            {commonRoom ? (
              <CommonRoom key={commonRoom.sceneId} session={commonRoom} character={character}
                activity={running ? phase : null} timeOfDay={timeOfDay}
                reduceMotion={sceneReduceMotion} friendship={friendship} friends={friends}
                paused={widgetMode}
                onChooseSeat={chooseCommonSeat} onCancel={leaveVisit} />
            ) : visiting ? (
            /* A friend's room: read-only (no edit, no move/remove/tint
               callbacks), their people drawn and named via `personas`.
               `activity` still flows to your guest; each NPC follows their
               own schedule. The `key` REMOUNTS the scene per
               room — camera, selection and wander offsets are per-room
               state, and React would otherwise reconcile the same component
               and carry all three across the swap. */
            <IsoRoom
              key={`visit-${visiting.friend.id}`}
              size={visiting.layout}
              placements={visiting.layout.placements}
              editMode={false}
              timeOfDay={timeOfDay}
              weather={weatherMode}
              activity={running ? phase : null}
              character={character}
              reduceMotion={sceneReduceMotion}
              paused={widgetMode}
              personas={visiting.personas}
              friendship={friendship}
              saveView={false}
              walkId={visiting.guestId ?? null}
              onWalkTo={moveVisitGuest}
            />
            ) : isoPreview ? (
              <IsoRoom
                key="home"
                size={homeScene.layout}
                placements={homeScene.layout.placements}
                conflictIds={roomEditConflictIds}
                pendingItemId={pendingIsoItemId} placementError={isoPlacementError}
                onPlaceItem={placeIsoItem} onCancelPlacement={cancelIsoPlacement}
                editMode={roomEditMode && !widgetMode}
                timeOfDay={timeOfDay}
                weather={weatherMode}
                highlightId={lastIsoAddedId}
                activity={running ? phase : null}
                character={character}
                mood={mood}
                reduceMotion={sceneReduceMotion}
                paused={widgetMode}
                onMoveItem={moveIsoItem}
                onRemoveItem={removeIsoItem}
                onRotateItem={rotateIsoItem}
                onResizeItem={resizeIsoItem}
                onDuplicateItem={duplicateIsoItem}
                onUndo={undoRoomEdit}
                onRedo={redoRoomEdit}
                onTintItem={setIsoItemTint}
                onDecorItem={setIsoItemDecor}
                onToggleItem={toggleIsoItem}
                personas={homeScene.personas}
                friendship={friendship}
                /* Walking at home: every persona is grabbable outside Decorate,
                   same rule and same target marker as a visit. Unlike a visit it
                   persists — see `walkIsoPersona`. */
                walkPersonas
                onWalkTo={moveHomePersona}
              />
            ) : (
              <Cottage
                weather={weatherMode}
                timeOfDay={timeOfDay}
                setting={cottageView}
                room={roomPlacements}
                editMode={roomEditMode && !widgetMode}
                onMoveItem={moveRoomItem}
                onDuplicateItem={duplicateRoomItem}
                onRemoveItem={removeRoomItem}
                onTintItem={setRoomItemTint}
                reduceMotion={reduceMotion}
                paused={widgetMode}
              />
            )}
          </Suspense>
        </ErrorBoundary>
      </motion.div>

      {/* Visiting chip: the way home is always on screen, same rule as the
          decorating chip below. */}
      <AnimatePresence>
        {(visiting || commonRoom) && (
          <motion.button
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            onClick={leaveVisit}
            aria-label={commonRoom
              ? t("visit.returnFromPlace", { place: label("commonPlaces", commonRoom.sceneId, COMMON_PLACES[commonRoom.sceneId].label) })
              : t("visit.returnFromFriend", { name: visiting.friend.displayName })}
            title={t("visit.returnHome")}
            className="room-action-chip pill glass absolute z-30 flex h-11 w-11 items-center justify-center gap-1.5 px-2 text-sm font-semibold text-glow shadow-soft hover:bg-white/10 xl:w-auto xl:max-w-[calc(100vw-24rem)] xl:justify-start xl:px-4"
          >
            <ArrowLeft aria-hidden className="shrink-0" size={16} strokeWidth={2.2} />
            {commonRoom ? <>
              <span className="hidden min-w-0 truncate xl:inline">{COMMON_PLACES[commonRoom.sceneId].icon} {label("commonPlaces", commonRoom.sceneId, COMMON_PLACES[commonRoom.sceneId].label)}</span>
              <span className="ml-1 hidden shrink-0 text-petal/60 xl:inline">· {t("visit.commonRoom")}</span>
            </> : <span className="hidden min-w-0 truncate xl:inline">{visiting.friend.avatar} {t("visit.inFriendRoom", { name: visiting.friend.displayName })}</span>}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Common-room conversation is deliberately session-local: it follows
          the simulated people currently in this visit without creating a
          durable private/group thread in the Friends API. */}
      {commonRoom && (
        <div className={hudWrapClass(false, hudVisibility.chat)}>
          <CommonRoomChat
            key={`chat-${commonRoom.sceneId}`}
            session={commonRoom}
            roomName={label("commonPlaces", commonRoom.sceneId, COMMON_PLACES[commonRoom.sceneId].label)}
            user={user}
            friendship={friendship}
            disabled={widgetMode || hudVisibility.chat === "hidden"}
          />
        </div>
      )}

      {/* Open-room visitors borrow the signature's bottom-left lane. Each
          guest is its own kick control: visible, keyboard reachable, and
          immediate because this only removes a simulated render layer. */}
      <AnimatePresence>
        {!visiting && !commonRoom && !roomEditMode && homeVisitors.length > 0 && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            className="room-visitors-chip glass absolute z-30 flex min-h-11 items-center gap-1.5 rounded-full px-2.5 py-1.5 shadow-soft"
            aria-label="Room visitors"
          >
            <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-petal/50">
              visiting
            </span>
            {homeVisitors.map((guest) => (
              <button
                key={guest.id}
                type="button"
                onClick={() => kickHomeVisitor(guest.id)}
                title={`Ask ${guest.label} to leave`}
                aria-label={`Ask ${guest.label} to leave`}
                className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-cream transition hover:bg-white/20"
              >
                <span aria-hidden="true">{guest.avatar}</span>
                {guest.label}
                <X size={11} className="text-petal/60" />
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Editor controls keep a labelled exit and recovery actions visible. */}
      <AnimatePresence>
        {roomEditMode && !widgetMode && !visiting && !commonRoom && <DecorateToolbar
          onBrowse={openFurnitureCatalog} onSave={saveRoomEdit} onCancel={cancelRoomEdit}
          dirty={roomEditDirty} saving={roomEditSaving}
          onUndo={undoRoomEdit} onRedo={redoRoomEdit} canUndo={isoPreview && canUndoRoomEdit} canRedo={isoPreview && canRedoRoomEdit} />}
      </AnimatePresence>

      {/* The bottom-right rail is fixed in the same lane as a newly-opened
          drawer. Let the foreground drawer own that lane; otherwise the rail
          protrudes from underneath its rounded bottom and can cover the last
          controls in a long panel. It stays mounted so its clock/menu state
          and intro animation are not restarted when the drawer closes. */}
      <div
        className={
          openPanels.length > 0
            ? "pointer-events-none invisible opacity-0 transition-opacity duration-300"
            : "opacity-100 transition-opacity duration-300"
        }
      >
        <TopBar clockVisibility={hudVisibility.clock} />
      </div>
      <Dock active={openPanels.map((p) => p.key)} onSelect={toggleDockPanel} onWarm={warmPanel} challengesEnabled={challengesEnabled} />
      </div>

      {/* Shared error toast — top-centre (the one HUD zone nothing owns).
          Outside the decorating visibility wrapper: failures matter in every
          mode. The wrapper div centres it because framer-motion owns the
          motion.div's transform (a -translate-x-1/2 there would be lost). */}
      <div
        // The wrapper is always mounted, so aria-live here announces each new
        // toast as it appears. Only the pill itself takes pointer events —
        // this strip spans the window and would otherwise eat clicks on the
        // scene behind it.
        aria-live="polite"
        className="toast-rail pointer-events-none absolute inset-x-0 z-50 flex justify-center"
      >
        <AnimatePresence>
          {toast && (
            <motion.button
              key={toast.id}
              type="button"
              onClick={dismissToast}
              title="Dismiss"
              initial={{ y: -16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -16, opacity: 0 }}
              className="glass pointer-events-auto rounded-full px-4 py-2 text-xs font-semibold text-cream shadow-soft transition hover:bg-white/15"
            >
              {toast.message}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className={widgetMode ? "scene-paused pointer-events-none invisible opacity-0" : undefined}>
      <AnimatePresence>
        {openPanels.map(({ key, pinned }, i) => {
          const Def = PANELS[key];
          return (
            <Drawer
              key={key}
              title={t(Def.titleKey)}
              subtitle={t(Def.subtitleKey)}
              pinned={pinned}
              reduceMotion={reduceMotion}
              onTogglePin={() => togglePin(key)}
              onClose={() => closePanel(key)}
              offset={i * 28}
              zIndex={frontKey === key ? 40 : 30}
              onPointerDownCapture={() => setFrontKey(key)}
            >
              {/* Each panel is its own chunk; the fallback is a beat at most
                  (local file), so keep it quiet rather than a spinner. */}
              <Suspense
                fallback={<p className="px-1 py-4 text-xs text-petal/40">{t("common.opening", undefined, "Opening…")}</p>}
              >
                <Def.Comp {...(key === 'room' ? {
                  catalogRequest,
                  catalogState, onCatalogState: setCatalogState,
                  onItemPlaced: () => closePanel('room'),
                } : {})} />
              </Suspense>
            </Drawer>
          );
        })}
      </AnimatePresence>
      </div>

      {/* The HUD cards own the scene's top corners (focus card left, to-do
          right) — exactly where wall items can now be placed. So each steps
          aside while decorating, ADDITIONALLY to whatever its own Settings
          visibility says. Hidden via `visibility`, NOT unmounting/
          display:none: those replay the .intro-chrome boot animation on
          return (1.5s of invisible chrome), while visibility:hidden also
          removes them from hit-testing without restarting anything. "Faded"
          stays interactive — it's a quieter HUD, not a hidden one. Timers
          keep ticking in the store regardless of any of this.
          The focus card ALONE ignores widgetMode here — Widget Mode's whole
          point is showing it, so it overrides even a Settings "Hidden" for
          Session & timer while active; everything else below still folds
          away via hudWrapClass(roomEditMode || widgetMode, ...). */}
      <div className={widgetMode ? "opacity-100 transition-opacity duration-300" : hudWrapClass(roomEditMode, hudVisibility.timer)}>
        <HudFocusCard
          compact={widgetMode}
          onExpand={() => setWidgetMode(false)}
          onEdgeDismiss={() => {
            setHudVisibility("timer", "hidden");
            if (widgetMode) setWidgetMode(false);
          }}
        />
      </div>
      {/* Unlike the timer card, the task HUD is fixed in the same top-right
          lane drawers open into. Let the foreground drawer own that lane
          completely instead of leaving the task title peeking through above
          its header. Closing the last drawer restores the HUD in place. */}
      <div className={hudWrapClass(roomEditMode || widgetMode || openPanels.length > 0, hudVisibility.tasks)}>
        <HudTasks onOpenTasks={() => toggleDockPanel("tasks")} />
      </div>
      {/* Bottom-centre transport bar. Lives OUTSIDE the Sounds panel so the
          music keeps playing when the panel closes; hidden (not unmounted)
          while decorating so playback survives that too and the tint picker
          gets the bottom-centre spot. Same story in Widget Mode — the music
          keeps playing, only the bar itself steps out of sight. */}
      <div className={hudWrapClass(roomEditMode || widgetMode, hudVisibility.music)}>
        <MusicDock />
      </div>

      {/* rkive. — the maker's signature, same wordmark as the portfolio.
          Sits ON the bottom rail: same bottom-6, same 44px height, so its
          optical centre lines up with the transport bar and the clock
          cluster instead of floating a few px below them. The visiting
          chip borrows this exact spot, so the signature steps aside for a
          visit the same way it does for the decorating chip. Not part of
          the fade/hide settings — it's not a HUD element the patch notes
          were asking to quiet down. */}
      <div
        className={`profile-chip transition-opacity duration-300 intro-chrome absolute z-10 flex h-11 select-none items-center ${
          roomEditMode || widgetMode || homeVisitors.length > 0
            ? "invisible opacity-0"
            : "opacity-100"
        }`}
        style={{ visibility: visiting || commonRoom ? "hidden" : undefined }}
        title="Your profile"
      >
        <div className="glass pill flex h-11 items-center gap-2 px-4 text-cream shadow-soft">
          <span className="text-base leading-none">{user?.avatar || "🌙"}</span>
          <span className="text-sm font-semibold">{user?.displayName}</span>
        </div>
      </div>

      <CatalogModelStatus />
    </div>
  );
}
