import { useEventCallback } from '../hooks/useEventCallback';
import FurniturePlacementControls from './FurniturePlacementControls';
import IsoPlacementConflicts from './IsoPlacementConflicts';
import { CATALOG_MODELS } from '../services/catalogModels';
import IsoItemInspector from './IsoItemInspector';
import { useFurnitureMove } from '../hooks/useFurnitureMove';
import { furnitureFacingLabel } from "../lib/furnitureFacing";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TILE_W, WALL_H, project, floorPoints, floorPatch, wallRect } from "../lib/iso";
import {
  ISO_ITEMS,
  ISO_LIGHTING,
  clampIsoPlacement,
  envOf,
  footOf,
  lipRuns,
  personaCanSit,
  partitionPieces,
  petCanStand,
  seatFor,
  seatedPlacement,
  snapHalf,
  sortIsoScene,
  stackedPlacement,
  surfaceFor,
  tileOn,
  wallModeOf,
  wallRuns,
  wallSegment,
} from "../lib/isoRoom";
import { unproject } from "../lib/iso";
import { GLIDE_EASE, ambienceVars, glideMs } from "../lib/motion";
import { useNpcActivity } from "../hooks/useNpcActivity";
import { useIsoCamera } from "../hooks/useIsoCamera";
import { overSoftSpot, usePetRoaming } from "../hooks/usePetRoaming";
import { usePetGrowthClock } from "../hooks/usePetGrowthClock";
import { PET_DISPLAY_SCALE, petAppearance } from "../lib/pets";
import { isTypingTarget } from "../lib/typing";
import { ISO_SPRITES } from "./IsoItems";
import IsoCatalogModel, { hasCatalogModel } from './IsoCatalogModel';
import IsoBedTuck from "./IsoBedTuck";
import ExteriorWall from "./ExteriorWall";
import FloorSurface, { floorClipRuns } from "./IsoFloorSurface";
import PartitionWall from "./PartitionWall";
import PersonaNameTag from "./PersonaNameTag";
import { levelFor } from "../lib/friendship";
import IsoAtmosphere from "./IsoAtmosphere";
import IsoContactShadow from "./IsoContactShadow";
import IsoCarryOverlay from "./IsoCarryOverlay";
import { orderWorkstationSeats, resolveWorkstations, seatedWorkTarget } from "../lib/workstations";
import { furnitureDimensions, RESIZABLE_FURNITURE } from '../lib/furnitureDimensions';
import { useFurnitureResize } from '../hooks/useFurnitureResize';
import IsoResizeHandles from './IsoResizeHandles';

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

/**
 * One glide's clock, shared by anything that must ride it.
 *
 * The old glide was a FIXED 2.6s whatever the distance, so a half-tile
 * shuffle crept and a long hop sprinted — while the legs cycled at one fixed
 * rate. Now the duration comes from `glideMs` (constant screen speed, whole
 * steps), and this hook is also the truth about whether a glide is actually
 * IN FLIGHT: `moving` used to be "displaced from home", which after the
 * first-ever wander is true forever, so figures marched in place
 * indefinitely between glides — the single biggest thing that made the walk
 * read wrong.
 *
 * `facing` is the screen direction of the last real move (-1 left, +1
 * right; the sprites are drawn facing left, so +1 mirrors them). Decided per
 * glide, instant — the two-facings economy the rest of the catalog uses.
 *
 * Render-time: `ms` is computed against the LAST COMMITTED position, so the
 * new duration lands in the same commit as the new transform (an effect
 * would be one commit late and the glide would run at the previous
 * duration). The ref advances in the effect, after the commit. A re-render
 * without a position change renders `transform 0ms`, which is safe: a
 * running transition keeps the parameters it started with.
 */
function useGlide(x, y, active) {
  const prevRef = useRef({ x, y });
  const timerRef = useRef(null);
  const [flight, setFlight] = useState({ moving: false, facing: -1 });
  const prev = prevRef.current;
  const ms = active ? glideMs(Math.hypot(x - prev.x, y - prev.y)) : 0;
  useEffect(() => () => clearTimeout(timerRef.current), []);
  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = { x, y };
    if (!active) return;
    const dx = x - from.x;
    const dist = Math.hypot(dx, y - from.y);
    if (dist < 0.5) return;
    clearTimeout(timerRef.current);
    setFlight((f) => ({
      moving: true,
      // A near-vertical screen move keeps the old facing — flickering the
      // mirror on a 1px horizontal component reads as a twitch.
      facing: Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : f.facing,
    }));
    timerRef.current = setTimeout(
      () => setFlight((f) => (f.moving ? { ...f, moving: false } : f)),
      glideMs(dist) + 140
    );
  }, [x, y, active]);
  return { ms, moving: active && flight.moving, facing: flight.facing };
}

/**
 * May this placement be walked RIGHT NOW? ONE rule with two call sites that
 * must agree: the drag handler (may I start a walk order?) and the sprite (do I
 * offer a grab cursor?). A cursor on something that won't walk is a lie, and a
 * placement that walks without one is undiscoverable — so neither side gets to
 * hold its own copy of the condition.
 *
 * `editMode` belongs in here rather than at the call sites, which is what the
 * first cut got wrong: in Decorate a drag MOVES things, so the handler took the
 * edit path while the sprite went on advertising a walk. Unreachable while
 * visiting (never editable) and immediately visible at home.
 */
const walkableBy = (p, { editMode, walkId, walkPersonas }) =>
  !editMode &&
  // At home (`walkPersonas`) the PETS are yours too — a cat you can't pick
  // up in your own room reads as someone else's cat (owner request,
  // 2026-08-18). While visiting, only your guest placement (`walkId`) walks.
  (walkPersonas
    ? !!(ISO_ITEMS[p.item]?.persona || ISO_ITEMS[p.item]?.roamer)
    : walkId != null && p.id === walkId);

// One placed item, memo'd on its own: a roam tick (every ~3.5s with a pet in
// the room) or a selection change re-renders only the rows whose RESOLVED
// placement actually changed, not all ~150 on a full lot. The bail-out is
// real because `effective` returns untouched plain furniture by identity —
// only personas, stacked items and wanderers get fresh objects per render.
const PlacedItem = memo(function PlacedItem({
  p,
  editMode,
  activity,
  petNow,
  character,
  mood,
  reduceMotion,
  paused,
  onStartDrag,
  onCustomizeItem,
  // A visited room's people: {character, label} for THIS placement. Lets a
  // generic `resident` wear someone else's look without `self` semantics.
  personaInfo = null,
  // While visiting, YOUR placement takes walk orders — grabbable outside
  // edit mode (cursor + the footprint hit polygon say so).
  walkable = false,
  // Powered decorations can be clicked in the finished room. Decorate mode
  // keeps the normal select/drag gesture and exposes a power button instead.
  toggleable = false,
  placing = false,
}) {
  const item = ISO_ITEMS[p.item];
  const Sprite = ISO_SPRITES[p.item];
  const at = project(p.gx, p.gy);
  const customizable = editMode && !!onCustomizeItem;
  const persona = !!item?.persona;
  const glides = persona || !!item?.roamer;
  // Before the early return — a hook must run on every render.
  const glide = useGlide(at.x, at.y, glides && !editMode && !reduceMotion);
  const personaActivity = useNpcActivity(personaInfo?.npcUsername, activity, paused);
  if (!item || !Sprite) return null;
  const foot = footOf(p);
  // Wanderers use a CSS transform (transition = the glide);
  // everything else keeps the attribute transform (instant drags).
  //
  // The transition is a TRANSITION, so `animation: none` in the
  // reduced-motion block cannot touch it — the same hole the
  // lightning flash falls through, and it has to be closed the same
  // way, in JS. Under reduced motion nothing wanders anyway, but the
  // property is dropped rather than left armed.
  // CSS variables inherit, so these two properties on the placement
  // group desynchronise every animation inside the sprite — leaves,
  // flames, a chest rising — including sprites nobody has drawn yet.
  //
  // From the item's STORED square (`_hx`/`_hy`), never the resolved one.
  // `effective` overwrites gx/gy with the wander offset, so reading
  // p.gx here fed a value that changes every few seconds: each step
  // handed the sprite a new phase, restarting its walk cycle, its
  // breathing and its gesture clocks mid-motion. The comment said this
  // and the code did the opposite — a wanderer was the one kind of item
  // that couldn't hold a phase. From the position rather than a counter,
  // so they survive reordering (`sortIso` reshuffles these constantly).
  const ambience = ambienceVars(p._hx ?? p.gx, p._hy ?? p.gy);
  const placeProps =
    glides && !editMode && !reduceMotion
      ? {
          style: {
            transform: `translate(${at.x}px, ${at.y}px)`,
            // A soft start and settle — creatures amble, not slide. The
            // duration is per-glide (constant speed, whole steps) so the
            // stride always agrees with the ground covered.
            transition: `transform ${glide.ms}ms ${GLIDE_EASE}`,
            ...((toggleable || customizable) ? { cursor: "pointer" } : walkable && { cursor: "grab" }),
            ...ambience,
            ...(p.tint && { "--tint": p.tint }),
          },
        }
      : {
          transform: `translate(${at.x},${at.y})`,
          style: {
            ...((toggleable || customizable) ? { cursor: "pointer" } : walkable && { cursor: "grab" }),
            ...ambience,
            ...(p.tint && { "--tint": p.tint }),
          },
        };
  return (
    <g
      {...placeProps}
      data-placement-id={p.id}
      data-item={p.item}
      opacity={placing ? .72 : undefined}
      role={customizable || editMode ? "button" : undefined}
      tabIndex={customizable || editMode ? 0 : undefined}
      aria-label={editMode ? `Select ${item.label}` : customizable ? `Customize ${item.label}` : undefined}
      onKeyDown={customizable || editMode ? e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault(); e.stopPropagation(); onCustomizeItem?.(p.id);
        }
      } : undefined}
      className={editMode ? "room-item" : undefined}
      onPointerDown={(e) => onStartDrag?.(p, e)}
    >
      {/* Grab target = the item's FOOTPRINT diamond (plus its painted
          pixels via normal SVG hit-testing). A full bounding box
          would let tall items (the floor lamp's pole) blanket
          everything behind them. A walk-order target gets the same
          diamond — a body is small and a fingertip isn't. */}
      {(editMode || walkable) && (
        <polygon points={floorPatch(0, 0, foot[0], foot[1])} fill="transparent" />
      )}
      {toggleable && !editMode && (
        <rect
          x={-4}
          y={-item.hitH}
          width={Math.max(18, (foot[0] * TILE_W) / 2 + 8)}
          height={item.hitH}
          fill="transparent"
        />
      )}
      {/* Contact shadow: one soft ellipse sized to the footprint,
          under every grounded item. This is most of what makes the
          sprites read as sitting IN the room instead of pasted on
          (flat rugs/ponds and wall decor obviously except). */}
      {!item.wall && (item.layer || 0) >= 0 && !p._seat && !p._rest &&
        <IsoContactShadow foot={foot} height={item.hitH}
          scale={item.roamer ? petAppearance(p, petNow).scale * (PET_DISPLAY_SCALE[p.item] || 1) : 1} />}
      {/* Mirroring about the origin is a grid TRANSPOSE — the item
          faces the other wall and its footprint swaps to match.
          GLBs own their orientation in the model renderer. Apply this SVG
          flip only to actors and fallback drawings. */}
      {(() => {
        // The mirror serves two masters now: the odd ROTATIONS (a grid
        // transpose) and the walk FACING (the sprites are drawn facing
        // screen-left, so a rightward glide flips them toward where they're
        // going — before this, a figure slid backward while looking at you).
        // XOR, because two mirrors cancel.
        const flip = ((p._seatRot ?? p.rot ?? 0) % 2 === 1) !== (glide.facing > 0);
        const spriteFlip = persona && p._lie
          ? (p._lieFacing || 0) % 2 === 1
          : flip;
        const sprite = persona ? (
          <g transform={p._seat ? `translate(0, ${-p._seat})` : undefined}>
            <Sprite
              seated={!!p._seat && !p._lie}
              lying={!!p._lie}
              lyingReversed={p._lieFacing >= 2}
              lyingRise={p._lieRise || 0}
              lyingLift={p._lieLift || 0}
              seatH={p._seat || 0}
              seatPose={p._seatPose}
              workTarget={p._workTarget}
              activity={personaActivity}
              moving={glide.moving}
              facing={p._facing || "front"}
              // Only YOU wear the profile's character and think
              // thoughts. Passing them to every persona turned a
              // table of four into four copies of the same person.
              // (A VISITED room's people are the exception — their looks
              // arrive per-placement via `personaInfo`.)
              character={item.self ? character : personaInfo?.character}
              mood={item.self ? mood : undefined}
              // The mirror wraps this whole sprite in scale(-1,1), which
              // would draw the thought bubble's book and mug back-to-front.
              // Tell it, so it can undo the flip for that one artwork.
              mirrored={spriteFlip}
            />
          </g>
        ) : item.roamer ? (
          // Animals are DRAWN in profile — that's their walking pose — so
          // "side" is their default; a vertical-dominant glide turns them
          // toward or away from the camera the same way it turns a person.
          <Sprite pet={p} now={petNow} awake={!!p._awake} moving={glide.moving} facing={p._facing || "side"} look={p.look} />
        ) : (
          <g transform={p._rest ? `translate(0, ${-p._rest})` : undefined}>
            {/* The model renderer owns GLB orientation. Only the SVG fallback
                needs the scene's transpose and rear-view props. */}
            <IsoCatalogModel
              item={p.item}
              tint={p.tint}
              decor={p.decor}
              colors={p.colors}
              dimensions={p.dimensions}
              rot={p.rot || 0}
              lit={!p.off}
              showLaptop={p.item === 'desk' && !p._equipped}
            >
              <g transform={hasCatalogModel(p.item) && flip ? 'scale(-1,1)' : undefined}>
                <Sprite
                  showLaptop={!p._equipped}
                  rot={(p.rot || 0) % 2}
                  back={(p.rot || 0) >= 2}
                  variant={item.variants?.[p.tint]}
                  lit={!p.off}
                  colors={p.colors}
                  dimensions={p.dimensions}
                />
              </g>
            </IsoCatalogModel>
          </g>
        );
        // Facing default is -1 (drawn direction) and furniture never glides,
        // so for everything but a walker this is exactly the old rot mirror.
        return (
          <>
            {spriteFlip && !hasCatalogModel(p.item) ? <g transform="scale(-1,1)">{sprite}</g> : sprite}
            {persona && <IsoBedTuck lieOn={p._lieOn} personaAt={at} />}
          </>
        );
      })()}
    </g>
  );
});

// A visited room's name tag. Its own component because it shares `useGlide`
// with the sprite it labels: the label must ride the SAME per-glide clock
// (duration ∝ distance now, not a shared constant) or it teleports ahead and
// hovers over empty floor until its person catches up.
function PersonaTag({ p, label, glides, npcUsername, friendship }) {
  const at = project(p.gx, p.gy);
  const glide = useGlide(at.x, at.y, glides);
  // Tuned by screenshot, not by the catalog: `hitH` is the grab REGION's
  // height (generous over any body), and using it hung every tag a full head
  // above its person. These sit the tag just over the hair for the default
  // body in both poses.
  const lift = p._seat ? p._seat + 27 : 51;
  const bond = npcUsername ? levelFor(friendship?.[npcUsername] || 0, npcUsername) : null;
  const relationship = {
    heartProgress: bond?.frac,
    heartId: npcUsername,
    heartLabel: bond ? `${label}: ${bond.label}` : undefined,
  };
  return glides ? (
    <PersonaNameTag
      style={{
        transform: `translate(${at.x}px, ${at.y - lift}px)`,
        transition: `transform ${glide.ms}ms ${GLIDE_EASE}`,
      }}
      {...relationship}
    >
      {label}
    </PersonaNameTag>
  ) : (
    <PersonaNameTag x={at.x} y={at.y - lift} {...relationship}>
      {label}
    </PersonaNameTag>
  );
}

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
const EMPTY_PLACEMENTS = [];

// Camera and input boundary. Panning moves one DOM layer until release;
// zooming changes the SVG viewBox. Stable scene props keep camera updates
// out of the memoized IsoScene subtree. App reads timer status, not its tick.
function IsoRoom({
  size,
  placements = EMPTY_PLACEMENTS,
  editMode = false,
  conflictIds,
  pendingItemId, placementError, onPlaceItem, onCancelPlacement,
  timeOfDay = "night",
  weather = "off",
  highlightId = null,
  activity = null,
  character,
  mood = null,
  reduceMotion = false,
  paused = false,
  personas = null,
  friendship = null,
  // False while VISITING: a pan around a friend's room must not overwrite
  // the saved HOME camera, and a visit opens framed on the room rather than
  // wherever home was last zoomed. (App remounts the scene per room via
  // `key`, so this initializer runs fresh for every visit.)
  saveView = true,
  // Carrying is available outside edit mode. HeldFigure follows the pointer;
  // the target diamond reports whether the drop is legal. Release calls
  // onWalkTo(id, gx, gy), and the remounted person appears at the new spot.
  // walkId allows only the guest while visiting; walkPersonas allows every
  // owned persona at home. Furniture still moves only through edit mode.
  walkId = null,
  walkPersonas = false,
  onWalkTo,
  onMoveItem,
  onRemoveItem,
  onRotateItem,
  onResizeItem,
  onDuplicateItem,
  onUndo,
  onRedo,
  onTintItem,
  onDecorItem,
  onToggleItem,
}) {
  const petNow = usePetGrowthClock(placements);
  const [selectedId, setSelectedId] = useState(null);
  const [inspectorMode, setInspectorMode] = useState("place");
  const customizeItem = useEventCallback(id => {
    if (!editMode || (pendingItemId && pendingItemId !== id)) return;
    setInspectorMode("place");
    setSelectedId(id);
  });
  const walkRef = useRef(null);
  // A powered decoration toggles only when the pointer is released without
  // becoming a pan. Pointer-down is too early: touch users commonly begin a
  // camera drag on whatever furniture happens to be under their finger.
  const toggleRef = useRef(null);
  const heldRef = useRef(null);
  // The marker alone — kept out of IsoScene so pointer-rate target updates
  // never re-render the scene subtree.
  const [walkTarget, setWalkTarget] = useState(null);
  const pointerOnItemRef = useRef(false); // last pointerdown hit furniture
  const {
    svgRef,
    panLayerRef,
    view,
    toWorld,
    beginPan,
    movePan,
    cancelPan,
    commitPan,
    resetView,
  } = useIsoCamera({ size, saveView, enabled: !paused });

  useEffect(() => {
    if (!editMode) setSelectedId(null);
  }, [editMode]);

  // A freshly-added item arrives SELECTED (highlight + buttons + picker), so
  // the user immediately sees what appeared and where to drag it.
  useEffect(() => {
    if (highlightId) customizeItem(highlightId);
  }, [highlightId, customizeItem]);

  // Centre the room around world (320,240), whatever its dimensions (the
  // bounding rect, ignoring cuts — a stable centre while cuts toggle).
  // IsoScene derives the same centre; the wrapper needs it for hit-testing.
  const farL = project(0, size.d);
  const farR = project(size.w, 0);
  const front = project(size.w, size.d);
  const cx = 320 - (farL.x + farR.x) / 2;
  const cy = 240 - (-WALL_H - 8 + front.y + 14) / 2;

  const toScene = (e) => {
    const p = toWorld(e);
    return p ? { x: p.x - cx, y: p.y - cy } : null;
  };
  const movement = useFurnitureMove({ placements, size, editMode, onMove: onMoveItem, svgRef,
    toGrid: event => { const point = toScene(event); return point ? unproject(point.x, point.y) : null; } });
  const { start: startMove, isDragging: isMoving } = movement;
  const resize = useFurnitureResize({ placements, size, editMode, onResize: onResizeItem, svgRef,
    toGrid: event => { const point = toScene(event); return point ? unproject(point.x, point.y) : null; } });

  useEffect(() => {
    if (!editMode && !selectedId) return;
    const onKey = event => {
      if (event.defaultPrevented || isMoving() || resize.active) return;
      const placeKey = event.key === 'Enter' && !event.target.closest?.('[data-item-inspector], [data-rotate-item], [data-resize-item], [data-resize-corner], [role="toolbar"], button');
      if (pendingItemId && (event.key === 'Escape' || (!isTypingTarget(event.target) && placeKey))) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (event.key === 'Escape') onCancelPlacement?.(); else onPlaceItem?.();
        return;
      }
      if (event.key === 'Escape' && selectedId) {
        event.preventDefault(); event.stopImmediatePropagation(); setSelectedId(null); return;
      }
      if (!editMode || isTypingTarget(event.target)) return;
      const command = event.ctrlKey || event.metaKey;
      if (command && event.key.toLowerCase() === 'z') {
        event.preventDefault(); (event.shiftKey ? onRedo : onUndo)?.(); return;
      }
      if (command && event.key.toLowerCase() === 'y') { event.preventDefault(); onRedo?.(); return; }
      if (!selectedId || command || event.altKey) return;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation(); setSelectedId(null); return;
      }
      if (event.target.closest?.('[data-item-inspector], [data-resize-item], [data-resize-corner]')) return;
      const placement = placements.find(p => p.id === selectedId);
      if (!placement) return;
      const arrow = { ArrowLeft: [-.5, 0], ArrowRight: [.5, 0], ArrowUp: [0, -.5], ArrowDown: [0, .5] }[event.key];
      if (arrow) { event.preventDefault(); onMoveItem?.(selectedId, placement.gx + arrow[0], placement.gy + arrow[1]); }
      else if (event.key.toLowerCase() === 'r' || event.key === ',' || event.key === '.') {
        event.preventDefault(); onRotateItem?.(selectedId, event.shiftKey || event.key === ',' ? 1 : -1);
      } else if (event.shiftKey && event.key.toLowerCase() === 'd') {
        event.preventDefault(); onDuplicateItem?.(selectedId);
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault(); onRemoveItem?.(selectedId); setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editMode, selectedId, placements, onMoveItem, onRotateItem, onRemoveItem, onDuplicateItem, onUndo, onRedo, isMoving, resize.active, pendingItemId, onPlaceItem, onCancelPlacement]);
  useEffect(() => {
    if (selectedId && !placements.some(p => p.id === selectedId)) setSelectedId(null);
  }, [placements, selectedId]);

  // Stable across camera moves (its deps are the room's centring, never the
  // view) — a changing identity here alone would defeat IsoScene's memo.
  const onStartDrag = useCallback(
    (placement, e) => {
      if (editMode && pendingItemId && placement.id !== pendingItemId) { e.preventDefault(); e.stopPropagation(); return; }
      if (!editMode) {
        if (ISO_ITEMS[placement.item]?.toggleable && onToggleItem) {
          pointerOnItemRef.current = true;
          toggleRef.current = {
            id: placement.id,
            clientX: e.clientX,
            clientY: e.clientY,
          };
          // Let this bubble to startPan. A drag pans the room; a stationary
          // release is recognized in endDrag and toggles the decoration.
          return;
        }
        // Grabbing a walkable placement starts a walk order. Everything else
        // falls through (no stopPropagation) so panning from furniture keeps
        // working.
        if (!onWalkTo || !walkableBy(placement, { editMode, walkId, walkPersonas })) return;
        e.stopPropagation();
        pointerOnItemRef.current = true;
        const foot = footOf(placement);
        // Where on the body you took hold. KEPT for the dangling figure only:
        // without it, grabbing someone by the ankles snaps them 50px up the
        // cursor the instant you move. The landing marker deliberately uses
        // the cursor itself in moveDrag, so the hand—not the trailing feet—
        // chooses the set-down tile.
        // The CTM math inline rather than via `toScene`, exactly as the edit
        // branch below does it: `toScene` is rebuilt every render, so depending
        // on it here would change this callback's identity every render and
        // defeat IsoScene's memo — the one thing the comment above forbids.
        const ctm0 = svgRef.current?.getScreenCTM();
        const w0 = ctm0
          ? new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm0.inverse())
          : null;
        const p0 = w0 ? { x: w0.x - cx, y: w0.y - cy } : null;
        const home = project(placement.gx, placement.gy);
        walkRef.current = {
          // Carried through the drag because `walkPersonas` arms MANY: the
          // order has to land on the one that was grabbed.
          id: placement.id,
          item: placement.item,
          rot: placement.rot || 0,
          tint: placement.tint,
          foot,
          gx: placement.gx,
          gy: placement.gy,
          ok: true,
          hold: p0 ? { dx: p0.x - home.x, dy: p0.y - home.y } : { dx: 0, dy: 0 },
          sx: home.x,
          sy: home.y,
        };
        setWalkTarget({ gx: placement.gx, gy: placement.gy, foot, ok: true, id: placement.id });
        svgRef.current?.setPointerCapture?.(e.pointerId);
        return;
      }
      e.stopPropagation();
      // dblclick isn't stopped by the pointerdown's stopPropagation — it still
      // reaches the svg root, where it would recenter the camera mid-decorating.
      pointerOnItemRef.current = true;
      customizeItem(placement.id);
      startMove(placement, e);
    },
    [editMode, cx, cy, walkId, walkPersonas, onWalkTo, onToggleItem, svgRef, customizeItem, startMove, pendingItemId]
  );
  const onClearSelect = useCallback(() => { onCancelPlacement?.(); setSelectedId(null); }, [onCancelPlacement]);

  // How far off the floor a carried figure hangs. Tuned by screenshot (same as
  // the name tags): enough that the feet clear the landing diamond and the gap
  // reads as air, little enough that the body stays next to the cursor holding
  // it.
  const HOLD_LIFT = 19;
  // The held figure's transform, written straight to the DOM. React never sets
  // this attribute (the JSX has no `transform` prop), so an imperative value
  // survives the re-renders the diamond causes — and the ref callback below
  // re-applies it after each one anyway.
  const applyHeld = () => {
    const walk = walkRef.current;
    const el = heldRef.current;
    if (!walk || !el) return;
    el.setAttribute("transform", `translate(${walk.sx}, ${walk.sy - HOLD_LIFT})`);
  };

  const moveDrag = (e) => {
    if (movement.move(e) || resize.move(e)) return;
    const walk = walkRef.current;
    if (walk) {
      const pt = toScene(e);
      if (!pt) return;
      // The body still hangs from the exact point you grabbed, but the CURSOR
      // chooses the landing tile. Using the dangling figure's feet here made
      // the drop trail below the pointer by almost a full character height —
      // the shadow looked like the control instead of the user's hand.
      walk.sx = pt.x - walk.hold.dx;
      walk.sy = pt.y - walk.hold.dy;
      applyHeld();
      const g = unproject(pt.x, pt.y);
      // Placements store a footprint origin; the cursor chooses its centre.
      // Without this offset, dropping at a small chair's centre misses its seat.
      const at = clampIsoPlacement(walk.item,
        snapHalf(g.gx - walk.foot[0] / 2), snapHalf(g.gy - walk.foot[1] / 2), size, walk.rot);
      // A pet's landing rule has no seat exception (there's no seated-cat
      // drawing); a persona lands on a seat or soft ground — the seated
      // life's carry rule.
      const ok = ISO_ITEMS[walk.item]?.roamer
        ? petCanStand(at.gx, at.gy, size, placements, walk.id, walk.item)
        : personaCanSit(at.gx, at.gy, size, placements, walk.id);
      // The FIGURE follows every pointermove (imperatively, above — 60Hz of
      // React state for a 100-node sprite is exactly what this layer exists to
      // avoid); only the diamond and its legality are state, and those change a
      // few times a drag.
      if (walk.gx === at.gx && walk.gy === at.gy && walk.ok === ok) return;
      walkRef.current = { ...walk, gx: at.gx, gy: at.gy, ok };
      setWalkTarget({ gx: at.gx, gy: at.gy, foot: walk.foot, ok, id: walk.id });
      return;
    }
    movePan(e);
  };

  const endDrag = (e) => {
    if (movement.end(e) || resize.end(e)) return;
    const walk = walkRef.current;
    if (walk) {
      walkRef.current = null;
      setWalkTarget(null);
      // Commit on a real release only — a cancelled pointer (touch
      // interrupted, capture lost, cursor gone) is an abort, not an order.
      if (e?.type === "pointerup" && walk.ok) onWalkTo?.(walk.id, walk.gx, walk.gy);
    }
    const toggle = toggleRef.current;
    toggleRef.current = null;
    const toggleClick =
      toggle &&
      e?.type === "pointerup" &&
      Math.hypot(e.clientX - toggle.clientX, e.clientY - toggle.clientY) < 6;
    if (toggleClick) {
      onToggleItem?.(toggle.id);
      // A tiny hand wobble within the click threshold is not a camera move.
      cancelPan();
      return;
    }
    commitPan();
  };

  const startPan = (e) => {
    if (!toggleRef.current) pointerOnItemRef.current = false;
    if (pendingItemId) { if (e.button === 0) onPlaceItem?.(); return; }
    setSelectedId(null);
    beginPan(e);
  };

  // The RAW placement, not the render-resolved one: the picker lives outside
  // the svg and only needs the stored tint and the item.
  const selectedRaw =
    selectedId ? placements.find((p) => p.id === selectedId) : null;

  return (
    <div className="pointer-events-auto absolute inset-0 select-none">
      <svg
        data-room-renderer="glb-composite"
        ref={svgRef}
        aria-label="Isometric room scene"
        data-iso-room-scene
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        /* A closed hand for as long as you're carrying someone — the cursor is
           the only "hand" in the picture, so it has to be the one that grips. */
        style={{ touchAction: "none", ...(walkTarget && { cursor: "grabbing" }) }}
        className="h-full w-full"
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onPointerDown={startPan}
        onDoubleClick={() => {
          // Recenter only from empty space — double-clicking furniture (two
          // quick drag-grabs) shouldn't fling the camera.
          if (pointerOnItemRef.current) return;
          resetView();
        }}
      >
        <g ref={panLayerRef} data-pan-layer="true" data-iso-room-art>
          <IsoScene
          petNow={petNow}
          size={size}
          placements={movement.active ? movement.placements : resize.placements}
          editMode={editMode}
          timeOfDay={timeOfDay}
          weather={weather}
          selectedId={selectedId}
          conflictIds={conflictIds}
          pendingItemId={pendingItemId}
          activity={activity}
          character={character}
          mood={mood}
          reduceMotion={reduceMotion}
          paused={paused}
          cx={cx}
          cy={cy}
          onStartDrag={onStartDrag}
          onCustomizeItem={editMode ? customizeItem : undefined}
          onRotateItem={onRotateItem}
          onStartResize={onResizeItem ? resize.start : undefined}
          onResizeKeyDown={resize.keyboard}
          resizeBlockedId={resize.blockedId}
          movePreview={movement.preview}
          onRemoveItem={onRemoveItem}
          onToggleItem={onToggleItem}
          onClearSelect={onClearSelect}
          personas={personas}
          friendship={friendship}
          walkId={walkId}
          walkPersonas={walkPersonas}
          carriedId={walkTarget?.id ?? null}
          />
          <IsoCarryOverlay
            petNow={petNow}
            placements={placements}
            target={walkTarget}
            cx={cx}
            cy={cy}
            walk={walkRef.current}
            heldRef={heldRef}
            applyHeld={applyHeld}
            character={character}
            personas={personas}
            friendship={friendship}
          />
        </g>
      </svg>

      {movement.preview && <p role="status" className={`pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 rounded-full bg-night/90 px-3 py-2 text-xs ${movement.preview.valid ? 'text-glow' : 'text-rose'}`}>
        {movement.preview.valid ? 'Release to preview placement' : 'Blocked — adjust before placing'}
      </p>}
      {pendingItemId && editMode && !movement.active && !resize.active && (!selectedRaw || inspectorMode === 'hidden') &&
        <FurniturePlacementControls error={placementError} onPlace={onPlaceItem} onCancel={onCancelPlacement}
          className="absolute left-1/2 top-6 z-40 max-w-[calc(100vw-2rem)] -translate-x-1/2" />}
      {selectedRaw && editMode && !movement.active && !resize.active && inspectorMode !== 'hidden' && <IsoItemInspector
        placement={selectedRaw} item={{ ...ISO_ITEMS[selectedRaw.item], defaultColor: CATALOG_MODELS[selectedRaw.item]?.defaultColor }} mode={inspectorMode} onMode={mode => {
          setInspectorMode(mode);
          if (mode === 'hidden') [...(svgRef.current?.querySelectorAll('[data-placement-id]') || [])].find(node => node.dataset.placementId === selectedId)?.focus();
        }}
        onRotate={onRotateItem} onDuplicate={onDuplicateItem} onRemove={id => { onRemoveItem?.(id); setSelectedId(null); }}
        pending={!!pendingItemId} placementError={placementError} onPlace={onPlaceItem} onCancelPlacement={onCancelPlacement} onTint={onTintItem} onDecor={onDecorItem} onResize={onResizeItem}
        onDragResize={() => { setInspectorMode('hidden'); svgRef.current?.querySelector('[data-resize-item]')?.focus(); }}
        onClose={() => { onCancelPlacement?.(); setSelectedId(null); }} />}
    </div>
  );
}

export default memo(IsoRoom);
