import { memo, useEffect, useRef, useState } from 'react';
import { TILE_W, project, floorPatch } from '../lib/iso';
import { ISO_ITEMS, footOf } from '../lib/isoRoom';
import { GLIDE_EASE, ambienceVars, glideMs } from '../lib/motion';
import { useNpcActivity } from '../hooks/useNpcActivity';
import { PET_DISPLAY_SCALE, petAppearance } from '../lib/pets';
import { ISO_SPRITES } from './IsoItems';
import IsoCatalogModel, { hasCatalogModel } from './IsoCatalogModel';
import IsoBedTuck from './IsoBedTuck';
import PersonaNameTag from './PersonaNameTag';
import { levelFor } from '../lib/friendship';
import IsoContactShadow from './IsoContactShadow';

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

// One placed item, memo'd on its own: a roam tick (every ~3.5s with a pet in
// the room) or a selection change re-renders only the rows whose RESOLVED
// placement actually changed, not all ~150 on a full lot. The bail-out is
// real because `effective` returns untouched plain furniture by identity —
// only personas, stacked items and wanderers get fresh objects per render.
export const PlacedItem = memo(function PlacedItem({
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
export function PersonaTag({ p, label, glides, npcUsername, friendship }) {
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
