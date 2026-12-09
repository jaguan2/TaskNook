import IsoPlacementConflicts from './IsoPlacementConflicts';
import { furnitureFacingLabel } from '../lib/furnitureFacing';
import { memo, useMemo } from 'react';
import { WALL_H, project, floorPoints, floorPatch, wallRect } from '../lib/iso';
import {
  ISO_ITEMS,
  ISO_LIGHTING,
  envOf,
  footOf,
  lipRuns,
  partitionPieces,
  seatFor,
  seatedPlacement,
  sortIsoScene,
  stackedPlacement,
  surfaceFor,
  tileOn,
  walkableBy,
  wallModeOf,
  wallRuns,
  wallSegment,
} from '../lib/isoRoom';
import { ambienceVars } from '../lib/motion';
import { overSoftSpot, usePetRoaming } from '../hooks/usePetRoaming';
import ExteriorWall from './ExteriorWall';
import FloorSurface, { floorClipRuns } from './IsoFloorSurface';
import PartitionWall from './PartitionWall';
import IsoAtmosphere from './IsoAtmosphere';
import { orderWorkstationSeats, resolveWorkstations, seatedWorkTarget } from '../lib/workstations';
import { furnitureDimensions, RESIZABLE_FURNITURE } from '../lib/furnitureDimensions';
import IsoResizeHandles from './IsoResizeHandles';
import { PlacedItem, PersonaTag } from './IsoPlacedItem';

// The interactive isometric room: a resizable W×D tile floor whose
// items are dragged ON the grid with half-tile snapping. Same engine shape as
// the flat scene — pointer → getScreenCTM().inverse() → unproject → snap →
// clamp — which works because project/unproject are exact inverses.
//
// The room is NOT in a card: the SVG fills the viewport and the user flies a
// little camera over it — scroll wheel zooms (anchored at the cursor), drag
// on empty space pans, double-click recenters. All of it is plain viewBox
// math, which the drag engine is oblivious to because getScreenCTM already
// accounts for the viewBox.
//
// Re-declares the lampPool/lampCone gradient ids on purpose: only one scene
// (this or Cottage) is ever mounted, and RoomPanel previews reference them.
// A balustrade rather than a wall: high enough to enclose a terrace, low
// enough that you still read it as outdoors.
const LOW_WALL_H = 30;

const WINDOW_FRAME_FROM = 1.1;

const WINDOW_FRAME_LENGTH = 2.4;

const WINDOW_GLOW_FROM = 0.35;

const WINDOW_GLOW_LENGTH = 3.5;

// What the window (and the frame's little painting, which shares the
// gradient) sees at each time of day, plus how bright the string lights read.
const ISO_TIME = {
  // `wash` tints the pool of light the room sits in. Without it the scene was
  // identically dark at every hour — only the window and the string lights
  // changed, so "day" and "night" were near-indistinguishable. It sits BEHIND
  // the room and under no text, so it can be warmer and stronger than the
  // backdrop wash the to-do list has to stay readable against.
  // `lift` is daylight falling on the room's own surfaces — walls and floor,
  // never the furniture (that's drawn after, and tinting it would flatten
  // every colour the user picked). Without it the backdrop brightened but the
  // room stayed pitch dark inside it, which read as a night room cut out and
  // pasted onto a day sky.
  night: { skyTop: "#221b3f", skyBot: "#40355f", orb: "#f7e9e2", bulbs: 1, wash: "rgb(var(--color-wine))", washOpacity: 0.85, lift: null, liftOpacity: 0, glow: 1, windowLight: 0.12 },
  sunset: { skyTop: "#e2825e", skyBot: "#6d4470", orb: "#ffcf6a", bulbs: 0.75, wash: "#c9714a", washOpacity: 0.5, lift: "#ffb37a", liftOpacity: 0.14, glow: 0.7, windowLight: 0.68 },
  day: { skyTop: "#8ec9ea", skyBot: "#d3ecf7", orb: "#ffd76a", bulbs: 0.3, wash: "#c5a4ad", washOpacity: 0.3, lift: "#ffe7ba", liftOpacity: 0.11, glow: 0.25, windowLight: 0.9 },
};

// Scene content is independent of camera state. Pan transforms and viewBox
// updates belong to the wrapper, so camera movement does not rebuild this
// subtree's SVG nodes.
// Every prop holds its identity through a camera move; that is what lets
// the memo hold, and why the wrapper useCallback's what it passes down.
function IsoSceneInner({
  size,
  placements = [],
  editMode = false,
  timeOfDay = "night",
  weather = "off",
  selectedId = null,
  conflictIds,
  pendingItemId,
  // "focus" | "break" | null — what the timer is doing. A string, not two
  // booleans: the states are exclusive, and it still changes rarely enough that
  // the memo'd scene only re-renders on a phase edge rather than per tick.
  activity = null,
  petNow,
  character,
  mood = null,
  reduceMotion = false,
  cx,
  cy,
  onStartDrag,
  onCustomizeItem,
  onRotateItem,
  onStartResize,
  onResizeKeyDown,
  resizeBlockedId,
  movePreview,
  onRemoveItem,
  onToggleItem,
  onClearSelect,
  // Social personas: {placementId: {character, label, npcUsername?}} —
  // per-placement looks, name tags and optional NPC identity. Null when the
  // home has no temporary visitors.
  personas = null,
  friendship = null,
  // Who takes walk orders: one placement (your guest, while visiting) or every
  // persona (at home). See `walkableBy`.
  walkId = null,
  walkPersonas = false,
  // The one being carried right now, drawn by the overlay instead of here.
  carriedId = null,
  paused = false,
}) {
  const hour = ISO_TIME[timeOfDay] || ISO_TIME.night;
  const tod = { ...hour, windowLight: hour.windowLight * (weather === "off" ? 1 : weather === "cloudy" ? 0.55 : 0.3) };

  const { w, d } = size;
  const farL = project(0, d);
  const farR = project(w, 0);
  const front = project(w, d);

  // Mask-aware geometry: the floor's shape, and the walls and lip per tile edge.
  //
  // All of it depends ONLY on `size`, and all of it used to be recomputed on
  // every render — several O(w·d) sweeps plus the run-merging, at pointer rate
  // through a drag or a pan and again on every roam tick. On a 48×48 lot that is
  // thousands of tiles walked repeatedly for a value that hasn't changed since
  // the room was last resized. `wallRuns` alone was being called four times.
  const { floorClip, wallRunList, partitionRunList, lipRunList, leftSeg, rightSeg } = useMemo(
    () => ({
      floorClip: floorClipRuns(size),
      wallRunList: wallRuns(size),
      partitionRunList: partitionPieces(size),
      lipRunList: lipRuns(size),
      leftSeg: wallSegment("left", size),
      rightSeg: wallSegment("right", size),
    }),
    [size]
  );
  // Environment: everything the scene draws AROUND the tiles. `wallH` is 0
  // when there are none, so every wall-dependent bit of geometry falls away
  // from one number instead of from a scatter of `outdoors` checks.
  const env = envOf(size.env);
  // The layout's own walls override (user-picked) beats the floor's default.
  const walls = wallModeOf(size.env, size.walls);
  const wallH = walls === "full" ? WALL_H : walls === "low" ? LOW_WALL_H : 0;
  const lighting = ISO_LIGHTING[size.lighting] || ISO_LIGHTING.natural;
  // Wall glow, frame and floor projection are three parts of one window. Keep
  // the eligibility rule in one place so a shaped/low-wall room can never
  // gain a floating light patch after one branch changes independently.
  const hasWindow =
    env.window &&
    walls === "full" &&
    d >= 5 &&
    leftSeg.from <= WINDOW_GLOW_FROM &&
    leftSeg.to >= WINDOW_GLOW_FROM + WINDOW_GLOW_LENGTH;

  // People stay at their saved spots and resolve onto seats when applicable.
  // Pets roam through visual-only offsets, checked against floor and furniture;
  // their stored home positions do not change while roaming.
  const roamOffset = usePetRoaming({ placements, size, editMode, reduceMotion, paused });
  const workstations = useMemo(() => resolveWorkstations(placements), [placements]);
  // Someone in your hand isn't in the room. Filtered rather than hidden, and
  // that's load-bearing twice over: their name tag (drawn from this same list)
  // goes with them instead of hovering over empty floor, and UNMOUNTING is what
  // makes setting them down instant — `useGlide` starts fresh on a remount, so
  // there's no transition from where they used to be. A hidden-but-mounted
  // sprite would reappear at the old tile and walk over, which is the opposite
  // of what carrying somebody means.
  const effective = placements.filter((p) => p.id !== carriedId).map((p) => {
    const item = ISO_ITEMS[p.item];
    if (item?.roamer) {
      const off = roamOffset(p);
      const gx = off ? p.gx + off.dx : p.gx;
      const gy = off ? p.gy + off.dy : p.gy;
      // Awake while out wandering; asleep at home or curled on a rug.
      const moved = !!off && (Math.abs(off.dx) > 0.05 || Math.abs(off.dy) > 0.05);
      const awake = moved && !overSoftSpot(placements, gx, gy, footOf(p));
      // `_hx`/`_hy` carry the STORED square through, because gx/gy no longer
      // hold it. The ambience phase has to come from something that doesn't
      // move, or every step restarts the sprite's animations.
      return { ...p, gx, gy, _hx: p.gx, _hy: p.gy, _awake: awake, _facing: off?.facing };
    }
    // Small objects rest on whatever surface they're over — same trick as
    // seating, and equally render-only. The +0.1 gy nudge puts them a hair
    // nearer than the surface so the depth sort draws them ON it.
    if (item?.stacks) {
      const on = surfaceFor(p, placements);
      return on ? { ...p, ...stackedPlacement(p, on) } : p;
    }
    if (p.item === "desk" && workstations.get(p.id)?.equipped) return { ...p, _equipped: true };
    if (!item?.persona) return p;
    const seat = seatFor(p, placements);
    if (seat) {
      const seated = { ...p, ...seatedPlacement(p, seat) };
      return { ...seated, _workTarget: seatedWorkTarget(seated, seat, workstations,
        item.self ? character : personas?.[p.id]?.character) };
    }
    // Whether they're WALKING isn't derived here any more: displacement from
    // home is true forever once someone has wandered, which is how figures
    // came to march in place indefinitely. PlacedItem's useGlide watches the
    // resolved position and knows when a glide is actually in flight.
    const off = roamOffset(p);
    return off
      ? { ...p, gx: p.gx + off.dx, gy: p.gy + off.dy, _hx: p.gx, _hy: p.gy, _facing: off.facing }
      : p;
  });
  const sceneLayers = sortIsoScene(orderWorkstationSeats(effective, workstations), partitionRunList);
  const selectedPlacement =
    editMode && selectedId ? effective.find((p) => p.id === selectedId) : null;

  return (
    <>
        <defs>
          {/* soft pool of light the room sits in — replaces the old card */}
          <radialGradient id="isoAmbient" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" style={{ stopColor: tod.wash }} stopOpacity={tod.washOpacity} />
            <stop offset="1" style={{ stopColor: tod.wash }} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="isoWallL" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: size.wallColors?.left || "rgb(var(--color-blush))" }} />
            <stop offset="1" style={{ stopColor: size.wallColors?.left || "rgb(var(--color-rose))" }} />
          </linearGradient>
          <linearGradient id="isoWallR" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: size.wallColors?.right || "rgb(var(--color-rose))" }} />
            <stop offset="1" style={{ stopColor: size.wallColors?.right || "rgb(var(--color-wine))" }} />
          </linearGradient>
          <linearGradient id="isoFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "rgb(var(--color-wine))" }} />
            <stop offset="1" style={{ stopColor: "rgb(var(--color-night))" }} />
          </linearGradient>
          <linearGradient id="isoGrass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#48755a" />
            <stop offset="1" stopColor="#2e5540" />
          </linearGradient>
          {/* One gradient per environment floor. They stay OUTSIDE the theme
              variables on purpose — a café's terracotta and a library's dark
              boards are the environment's identity, not the app's accent. */}
          <linearGradient id="isoTile" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8a5b45" />
            <stop offset="1" stopColor="#5c3a2c" />
          </linearGradient>
          <linearGradient id="isoWood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6b4630" />
            <stop offset="1" stopColor="#3f2a1e" />
          </linearGradient>
          <linearGradient id="isoStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8f8a80" />
            <stop offset="1" stopColor="#5c5850" />
          </linearGradient>
          <linearGradient id="isoSnow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#edf2f3" />
            <stop offset="0.58" stopColor="#d8e3e8" />
            <stop offset="1" stopColor="#b9cad4" />
          </linearGradient>
          <linearGradient id="isoSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={tod.skyTop} />
            <stop offset="1" stopColor={tod.skyBot} />
          </linearGradient>
          <linearGradient id="isoScreen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a3a6b" />
            <stop offset="1" stopColor="#2c2148" />
          </linearGradient>
          <radialGradient id="lampPool">
            <stop offset="0" stopColor="#ffe9b0" />
            <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="isoWindowGlow">
            <stop offset="0" stopColor="#ffe8ac" stopOpacity="0.65" />
            <stop offset="0.58" stopColor="#ffc987" stopOpacity="0.24" />
            <stop offset="1" stopColor="#ffc987" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="isoWindowFloorLight" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff3ca" stopOpacity="0.62" />
            <stop offset="0.52" stopColor="#ffd68d" stopOpacity="0.32" />
            <stop offset="1" stopColor="#ffc276" stopOpacity="0" />
          </linearGradient>
          {/* soft contact shadow under every grounded item — one gradient,
              no filters (a 48×48 lot can hold dozens of these) */}
          {/* Floor vignette: clear in the middle, darker toward the rim. A big
              floor lit dead flat reads as a coloured plane — this is the cheap
              way to give it a centre, and it scales with the room because the
              ellipse is sized from the floor's own extents. */}
          <radialGradient id="isoVignette">
            <stop offset="0.45" stopColor="#000" stopOpacity="0" />
            <stop offset="0.8" stopColor="#000" stopOpacity="0.07" />
            <stop offset="1" stopColor="#000" stopOpacity="0.13" />
          </radialGradient>
          <radialGradient id="isoShadow">
            <stop offset="0" stopColor="#000" stopOpacity="0.32" />
            <stop offset="0.7" stopColor="#000" stopOpacity="0.12" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lampCone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe9b0" stopOpacity="0.8" />
            <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="isoMoodGlow">
            <stop offset="0" stopColor={lighting.color} stopOpacity="1" />
            <stop offset="0.55" stopColor={lighting.color} stopOpacity="0.55" />
            <stop offset="1" stopColor={lighting.color} stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="320" cy="250" rx="430" ry="330" fill="url(#isoAmbient)" />
        <ellipse
          cx="320"
          cy="250"
          rx="430"
          ry="330"
          fill="url(#isoMoodGlow)"
          opacity={lighting.opacity}
          className={size.lighting === "candle" && !reduceMotion ? "iso-light-breathe" : undefined}
          pointerEvents="none"
        />

        <g transform={`translate(${cx}, ${cy})`}>
          {/* ---------- walls (cut-aware: main walls plus the inner planes
              that step around a cut corner) ---------- */}
          {wallH > 0 &&
            wallRunList.map((run, i) => (
              <ExteriorWall
                key={`wall-${i}`}
                run={run}
                runs={wallRunList}
                height={wallH}
                lift={tod.lift}
                liftOpacity={tod.liftOpacity}
              />
            ))}
          {/* The seam where the two walls meet. It only exists if the back
              corner is actually floor — this used to test `size.cuts`, which
              validation converts to a `mask` long before the scene sees it, so
              the branch was dead and the seam drew over painted-away corners. */}
          {wallH > 0 && tileOn(size, 0, 0) && (
            <line x1="0" y1={-wallH} x2="0" y2="0" stroke="rgba(0,0,0,0.25)" strokeWidth="1.5" />
          )}

          {/* window on the left wall — only when that wall run covers it,
              and only at full height (a window poking above a low rail, or
              floating in open air, is nonsense the walls override made
              possible) */}
          {hasWindow && (
            <>
              {/* A broad local glow is the cozy cue; the window frame remains
                  crisp because it is painted on top. The wall-sized polygon
                  clips the gradient without introducing an SVG filter. */}
              <polygon
                data-window-glow="true"
                points={wallRect("left", WINDOW_GLOW_FROM, WINDOW_GLOW_LENGTH, 0, WALL_H)}
                fill="url(#isoWindowGlow)"
                opacity={tod.windowLight}
              />
              <polygon points={wallRect("left", WINDOW_FRAME_FROM, WINDOW_FRAME_LENGTH, 28, 70)} fill="#46396f" />
              <polygon points={wallRect("left", 1.25, 2.1, 34, 58)} fill="url(#isoSky)" />
              <circle cx={project(0, 2.3).x} cy={project(0, 2.3).y - 74} r="7" fill={tod.orb} />
              <polygon points={wallRect("left", 2.24, 0.12, 34, 58)} fill="#46396f" />
              <polygon points={wallRect("left", 1.25, 2.1, 60, 3.5)} fill="#46396f" />
              <polygon points={wallRect("left", 1.05, 2.5, 24, 5)} fill="#8a5346" />
            </>
          )}

          {/* string lights along the right wall's main run; they fade with
              daylight. A low rail still carries them (the terrace always
              has), but open air leaves nothing to string them from. */}
          {env.lights && walls !== "none" && rightSeg.to - rightSeg.from >= 4 && (
            <g opacity={tod.bulbs}>
              {(() => {
                const from = rightSeg.from + 0.5;
                const to = rightSeg.to - 0.5;
                const len = to - from;
                const bulbs = Math.max(3, Math.floor(len - 1));
                return (
                  <>
                    {walls === "low" && [from, to].map((gx) => {
                      const base = project(gx, 0);
                      return <line key={`support-${gx}`} data-string-light-support="true"
                        x1={base.x} y1={base.y - 101} x2={base.x} y2={base.y - LOW_WALL_H}
                        stroke="#4b3e42" strokeWidth="3.5" strokeLinecap="round" />;
                    })}
                    <path
                      d={`M ${project(from, 0).x} ${project(from, 0).y - 100} Q ${project(from + len / 2, 0).x} ${project(from + len / 2, 0).y - 68} ${project(to, 0).x} ${project(to, 0).y - 100}`}
                      stroke="#2b2350"
                      strokeWidth="2"
                      fill="none"
                    />
                    {Array.from({ length: bulbs }, (_, i) => {
                      const t = from + (len * (i + 1)) / (bulbs + 1);
                      const along = (t - from) / len;
                      const sag = 32 * Math.sin(Math.PI * along);
                      const base = project(t, 0);
                      return (
                        <g key={`bulb-${i}`} className="room-twinkle" style={{ animationDelay: `calc(var(--phase, 0s) - ${((i * 13) % 37) / 10}s)` }}>
                          <circle cx={base.x} cy={base.y - 100 + sag * 0.55 + 6} r="6" fill="#ffe9b0" opacity="0.2" />
                          <circle cx={base.x} cy={base.y - 100 + sag * 0.55 + 6} r="3" fill="#ffe9b0" opacity="0.9" />
                        </g>
                      );
                    })}
                  </>
                );
              })()}
            </g>
          )}

          {/* Front lip: the slab's thickness under every viewer-facing tile
              edge. Drawn BEFORE the floor on purpose. The skirt hangs straight
              down in screen space, so at a concave corner its lower end lands
              inside the top corner of the tile in FRONT of it — painted after
              the floor, that bit an ~7px dark wedge out of a perfectly good
              tile every time a floor plan stepped. Any floor pixel the skirt
              reaches belongs to a nearer tile, which is exactly what should
              occlude it, so letting the floor paint over it IS the fix. */}
          {lipRunList.map((run, i) => {
            const A =
              run.plane === "gy" ? project(run.from, run.at) : project(run.at, run.from);
            const B =
              run.plane === "gy" ? project(run.to, run.at) : project(run.at, run.to);
            return (
              <polygon
                key={`lip-${i}`}
                points={`${A.x},${A.y} ${B.x},${B.y} ${B.x},${B.y + 7} ${A.x},${A.y + 7}`}
                fill={env.lip[run.plane === "gx" ? 0 : 1]}
              />
            );
          })}

          {/* ---------- floor + grid (clipped to the painted tiles) ---------- */}
          <clipPath id="isoFloorClip">
            {floorClip.map(([tx, ty, len]) => (
              <polygon key={`t-${tx}-${ty}`} points={floorPatch(tx, ty, len, 1)} />
            ))}
          </clipPath>
          <g clipPath="url(#isoFloorClip)">
            {/* one big gradient sheet so tiles shade as ONE surface */}
            <polygon points={floorPoints(w, d)} fill={`url(#${env.floor})`} />
            <FloorSurface w={w} d={d} style={env.floorStyle} />
            {tod.lift && (
              <polygon points={floorPoints(w, d)} fill={tod.lift} opacity={tod.liftOpacity} />
            )}
            {/* sized from the floor's own diamond, so a 48×48 lot gets the
                same falloff shape a 5×4 one does */}
            <ellipse
              cx={(farL.x + farR.x) / 2}
              cy={front.y / 2}
              rx={(farR.x - farL.x) / 2}
              ry={front.y / 2}
              fill="url(#isoVignette)"
            />
          </g>
          {/* Window light belongs on TOP of the floor. This used to live with
              the wall window above, where the later floor sheet painted over
              it completely. Two projected shapes give the room a readable
              pool and brighter inner shaft without SVG filters. */}
          {hasWindow && (
            <g data-window-floor-light="true" clipPath="url(#isoFloorClip)" pointerEvents="none">
              <polygon
                points={floorPatch(0.15, 1.0, 2.5, 2.55)}
                fill="url(#isoWindowFloorLight)"
                opacity={tod.windowLight}
              />
              <polygon
                points={floorPatch(0.42, 1.28, 1.55, 1.72)}
                fill="#fff0bd"
                opacity={tod.windowLight * 0.07}
              />
              {/* The VC2 reference rooms rarely use an anonymous oval of
                  daylight: you can read the WINDOW in the light it throws.
                  Four quiet panes give the broad wash structure, while the
                  two narrow strips are the frame/mullion shadows stretching
                  into the room. They stay in grid space so the projection is
                  correct for every room size, and remain subordinate to the
                  furniture painted above them. */}
              <g data-window-pane-light="true" opacity={tod.windowLight * 0.24}>
                <polygon points={floorPatch(0.3, 1.12, 0.9, 0.92)} fill="#fff5d5" />
                <polygon points={floorPatch(0.3, 2.18, 0.9, 0.92)} fill="#fff5d5" />
                <polygon points={floorPatch(1.36, 1.12, 0.9, 0.92)} fill="#ffe4aa" />
                <polygon points={floorPatch(1.36, 2.18, 0.9, 0.92)} fill="#ffe4aa" />
              </g>
              <g data-window-mullion-shadow="true" opacity={tod.windowLight * 0.2}>
                <polygon points={floorPatch(1.2, 1.05, 0.14, 2.18)} fill="#5b3b54" />
                <polygon points={floorPatch(0.24, 2.08, 2.12, 0.13)} fill="#5b3b54" />
              </g>
            </g>
          )}
          {/* The tile grid is a placement aid: it belongs while you're
              decorating and nowhere else, now that the floor has a grain of
              its own to read.
              The lines used to carry `editMode ? … : …` for stroke, width and
              opacity — left over from when the grid was always drawn. Inside
              this `editMode &&` the false arms are unreachable, so they were
              three ways to describe a state that can't happen. */}
          {editMode && (
          <g clipPath="url(#isoFloorClip)">
            {Array.from({ length: d - 1 }, (_, i) => i + 1).map((gy) => (
              <line
                key={`gy-${gy}`}
                x1={project(0, gy).x}
                y1={project(0, gy).y}
                x2={project(w, gy).x}
                y2={project(w, gy).y}
                stroke="#f3c6c0"
                strokeWidth="0.7"
                opacity="0.18"
              />
            ))}
            {Array.from({ length: w - 1 }, (_, i) => i + 1).map((gx) => (
              <line
                key={`gx-${gx}`}
                x1={project(gx, 0).x}
                y1={project(gx, 0).y}
                x2={project(gx, d).x}
                y2={project(gx, d).y}
                stroke="#f3c6c0"
                strokeWidth="0.7"
                opacity="0.18"
              />
            ))}
          </g>
          )}
          {/* ---------- ambient occlusion where the walls meet the floor ----
              The junction was a hard line, so the floor read as a flat plane
              that the walls happened to stand on. Two stepped bands (flat
              tones, per MODELS.md — not a ramp) put air back in the corner,
              and because they're derived from the same per-edge wall runs they
              follow any drawn floor shape for free. */}
          {wallH > 0 && (
            <g clipPath="url(#isoFloorClip)">
              {wallRunList.map((run, i) => {
                const strip = (depth, opacity, key) => {
                  const pts =
                    run.plane === "gy"
                      ? floorPatch(run.from, run.at, run.to - run.from, depth)
                      : floorPatch(run.at, run.from, depth, run.to - run.from);
                  return <polygon key={key} points={pts} fill="#000" opacity={opacity} />;
                };
                return (
                  <g key={`ao-${i}`}>
                    {strip(0.75, 0.09, "far")}
                    {strip(0.3, 0.1, "near")}
                  </g>
                );
              })}
            </g>
          )}

          {/* ---------- what the room's own lights throw on the floor ------
              A light source that doesn't light anything is just a drawing.
              These pools are cast by the SCENE rather than by each sprite, so
              one `glow: [radius, strength]` in the catalog is all a new lamp
              needs, and they all dim together as the day comes up — lamplight
              at noon is what made the old hand-drawn pools read as stickers.
              Clipped to the floor and drawn under the furniture. */}
          <g clipPath="url(#isoFloorClip)">
            {effective.map((p) => {
              const glow = ISO_ITEMS[p.item]?.glow;
              if (!glow || p.off || tod.glow <= 0) return null;
              const f = footOf(p);
              const at = project(p.gx + f[0] / 2, p.gy + f[1] / 2);
              const [r, strength] = glow;
              // The pool LIVES, and a hearth doesn't live like a desk lamp:
              // flames get an irregular flicker, everything else a slow breathe.
              // A candle's flame used to dance over a pool of perfectly steady
              // light, which is what gave the lighting away as a drawing.
              //
              // Nested inside a <g> that carries the computed opacity on
              // purpose: the keyframes animate opacity in ABSOLUTE terms, so
              // putting them on this element would override
              // `strength * tod.glow` and burn a lamp at full brightness at
              // noon. Nested opacity multiplies, so the animation stays
              // relative to whatever the hour and the catalog asked for.
              return (
                <g
                  key={`glow-${p.id}`}
                  data-item-glow={p.id}
                  opacity={strength * tod.glow}
                  style={ambienceVars(p.gx, p.gy)}
                >
                  <ellipse
                    className={ISO_ITEMS[p.item].flicker ? "pool-flicker" : "pool-breathe"}
                    cx={at.x}
                    cy={at.y}
                    rx={r}
                    ry={r * 0.5}
                    fill="url(#lampPool)"
                  />
                </g>
              );
            })}
          </g>

          {/* Opaque dividers and furniture share painter order: a wall hides
              what is behind it without burying furniture on the near side. */}
          {sceneLayers.map((layer) => {
            if (layer.kind === "partition") {
              return (
                <PartitionWall
                  key={layer.key}
                  run={layer.partition}
                  height={WALL_H}
                  lift={tod.lift}
                  liftOpacity={tod.liftOpacity}
                />
              );
            }
            const p = layer.placement;
            return (
              <PlacedItem
                petNow={petNow}
                key={layer.key}
                p={p}
                editMode={editMode}
                placing={movePreview?.id === p.id}
                activity={activity}
                character={character}
                mood={mood}
                reduceMotion={reduceMotion}
                paused={paused}
                onStartDrag={onStartDrag}
                onCustomizeItem={onCustomizeItem}
                personaInfo={personas ? personas[p.id] : null}
                walkable={walkableBy(p, { editMode, walkId, walkPersonas })}
                toggleable={!!onToggleItem && !!ISO_ITEMS[p.item]?.toggleable}
              />
            );
          })}

          <IsoAtmosphere size={size} hasWindow={hasWindow}
            outdoors={walls !== "full" && (size.env === "garden" || size.env === "terrace")}
            timeOfDay={timeOfDay} weather={weather} quiet={reduceMotion || editMode} />

          {/* Name tags for a visited room's people — after the furniture so
              nothing buries a name (the selection-chrome rule), and OUTSIDE
              the sprite groups so a mirrored body never flips its label. */}
          {personas &&
            effective.map((p) => {
              const info = personas[p.id];
              if (!info?.label) return null;
              const item = ISO_ITEMS[p.item];
              return (
                <PersonaTag
                  key={`tag-${p.id}`}
                  p={p}
                  label={info.label}
                  npcUsername={info.npcUsername}
                  friendship={friendship}
                  glides={
                    (item?.persona || item?.roamer) && !editMode && !reduceMotion
                  }
                />
              );
            })}

          {editMode && <IsoPlacementConflicts placements={effective} conflictIds={conflictIds} />}

          {/* selection chrome LAST — the highlight and ⟳/✕ buttons must sit
              above every item, or nearer furniture buries them (user-hit) */}
          {selectedPlacement &&
            (() => {
              const p = selectedPlacement;
              const item = ISO_ITEMS[p.item];
              const at = project(p.gx, p.gy);
              const foot = footOf(p);
              const hitR = project(foot[0], 0);
              const canResize = RESIZABLE_FURNITURE[p.item] && onStartResize;
              const removeX = hitR.x + (canResize ? 27 : 4);
              const remove = () => { onRemoveItem?.(p.id); onClearSelect?.(); };
              return (
                <g transform={`translate(${at.x},${at.y})`}>
                  <polygon
                    points={floorPatch(0, 0, foot[0], foot[1])}
                    fill="none"
                    stroke={movePreview ? (movePreview.valid ? '#9dd2ac' : '#ed8393') : conflictIds?.includes(p.id) ? '#ff6577' : pendingItemId === p.id ? '#9dd2ac' : '#ffe9b0'}
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                    opacity="0.9"
                  />
                  {canResize && !item.wall && <IsoResizeHandles placement={p} foot={foot} label={item.label}
                    blocked={resizeBlockedId === p.id} onStart={onStartResize} onKeyboard={onResizeKeyDown} />}
                  <g
                    className="room-remove"
                    data-rotate-item={p.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Rotate ${item.label}. Facing ${furnitureFacingLabel(p)}.`}
                    onKeyDown={e => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault(); e.stopPropagation(); onRotateItem?.(p.id);
                      }
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onRotateItem?.(p.id);
                    }}
                  >
                    <title>Rotate {item.label.toLowerCase()}</title>
                    <circle cx={hitR.x - 18} cy={-item.hitH - 2} r="9" fill="#8a7ac2" />
                    <path
                      d={`M${hitR.x - 22} ${-item.hitH - 2} a4.5 4.5 0 1 1 1.4 3.2`}
                      stroke="#fff"
                      strokeWidth="1.8"
                      fill="none"
                      strokeLinecap="round"
                    />
                    <path
                      d={`M${hitR.x - 23.5} ${-item.hitH + 3.5} l2.6 -1.2 l0.4 2.9 z`}
                      fill="#fff"
                    />
                  </g>
                  {canResize && (() => {
                    const dimensions = furnitureDimensions(p), x = hitR.x + 4, y = -item.hitH - 2;
                    const blocked = resizeBlockedId === p.id;
                    return <g data-resize-item={p.id} role="button" tabIndex={0}
                      aria-label={`Resize ${item.label.toLowerCase()}. ${dimensions.w} by ${dimensions.d} tiles. Arrow keys adjust width and length. Home restores original size.`}
                      style={{ cursor: 'nwse-resize' }}
                      onPointerDown={event => onStartResize(p, event)}
                      onKeyDown={event => onResizeKeyDown?.(p, event)}>
                      <title>Drag to resize · half tiles · arrow keys · Home resets</title>
                      <circle cx={x} cy={y} r="10" fill={blocked ? '#b55b70' : '#6c9e96'} />
                      <path d={`M${x - 4} ${y + 4} l8 -8 M${x - 4} ${y + 1} v3 h3 M${x + 1} ${y - 4} h3 v3`}
                        fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      {blocked && <text x={x} y={y - 14} textAnchor="middle" fill="#f0a4b5" fontSize="8" pointerEvents="none"
                        data-resize-label={p.id}>No space</text>}
                    </g>;
                  })()}
                  {item.toggleable && onToggleItem && (
                    <g
                      className="room-remove"
                      data-power-toggle={p.id}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onToggleItem(p.id);
                      }}
                    >
                      <title>{p.off ? "Turn on" : "Turn off"}</title>
                      <circle
                        cx={hitR.x - 40}
                        cy={-item.hitH - 2}
                        r="9"
                        fill={p.off ? "#6e6877" : "#7c9f79"}
                      />
                      <path
                        d={`M${hitR.x - 40} ${-item.hitH - 8} v6`}
                        stroke="#fff"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                      <path
                        d={`M${hitR.x - 43.5} ${-item.hitH - 5.5} a5 5 0 1 0 7 0`}
                        stroke="#fff"
                        strokeWidth="1.8"
                        fill="none"
                        strokeLinecap="round"
                      />
                    </g>
                  )}
                  <g
                    className="room-remove"
                    data-remove-item={p.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${item.label.toLowerCase()}`}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault(); e.stopPropagation(); remove();
                      }
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      remove();
                    }}
                  >
                    <title>Remove {item.label.toLowerCase()}</title>
                    <circle cx={removeX} cy={-item.hitH - 2} r="9" fill="#d96a6a" />
                    <path
                      d={`M${removeX - 4} ${-item.hitH - 6} l8 8 M${removeX + 4} ${-item.hitH - 6} l-8 8`}
                      stroke="#fff"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              );
            })()}
        </g>
    </>
  );
}

const IsoScene = memo(IsoSceneInner);

export default IsoScene;
