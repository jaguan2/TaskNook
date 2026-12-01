import { useEventCallback } from '../hooks/useEventCallback';
import FurniturePlacementControls from './FurniturePlacementControls';
import { CATALOG_MODELS } from '../services/catalogModels';
import IsoItemInspector from './IsoItemInspector';
import { useFurnitureMove } from '../hooks/useFurnitureMove';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { WALL_H, project } from '../lib/iso';
import {
  ISO_ITEMS,
  clampIsoPlacement,
  footOf,
  personaCanSit,
  petCanStand,
  snapHalf,
  walkableBy,
} from '../lib/isoRoom';
import { unproject } from '../lib/iso';
import { useIsoCamera } from '../hooks/useIsoCamera';
import { usePetGrowthClock } from '../hooks/usePetGrowthClock';
import { isTypingTarget } from '../lib/typing';
import IsoCarryOverlay from './IsoCarryOverlay';
import { useFurnitureResize } from '../hooks/useFurnitureResize';
import IsoScene from './IsoScene';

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
