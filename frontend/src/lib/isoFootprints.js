import { cleanFurnitureDimensions } from './furnitureDimensions';
import { ISO_ITEMS } from './isoCatalog';

/** Saved turns: 0 = south, 1 = east, 2 = north, 3 = west for +Z-front models.
 * Odd turns transpose the footprint; rear turns use the GLB's actual geometry.
 * Wall mounts and customized SVG actors keep their two supported orientations. */
export const ROTATIONS = [0, 1, 2, 3];

export function rotationsFor(itemKey) {
  const item = ISO_ITEMS[itemKey];
  return !item || item.wall || item.persona || item.roamer ? 2 : 4;
}

/** Coerce any stored rot into one this item can actually be drawn in. */
export function normalizeRot(itemKey, rot) {
  const n = Number.isInteger(rot) ? ((rot % 4) + 4) % 4 : 0;
  return n < rotationsFor(itemKey) ? n : n % 2;
}

/** The next rotation the ⟳ button should step to. */
export const nextRot = (itemKey, rot = 0) =>
  (normalizeRot(itemKey, rot) + 1) % rotationsFor(itemKey);

/** Footprint for a rotation. Odd turns transpose it; a half turn doesn't
 *  change which tiles are covered, only which way the thing looks. */
export const footOf = (itemOrPlacement, rot) => {
  const placement = typeof itemOrPlacement === 'object' ? itemOrPlacement : null;
  const itemKey = placement ? placement.item : itemOrPlacement;
  const dimensions = placement && cleanFurnitureDimensions(itemKey, placement.dimensions);
  const f = dimensions ? [dimensions.w, dimensions.d] : ISO_ITEMS[itemKey]?.foot || [1, 1];
  const rotation = rot ?? placement?.rot ?? 0;
  return rotation % 2 ? [f[1], f[0]] : f;
};

/** Half-tile snapping: fine enough to feel free, aligned enough to feel tidy. */
export const snapHalf = (v) => Math.round(v * 2) / 2;

/** Do two placements' footprints overlap on the floor? */
export function footprintsOverlap(a, b) {
  const af = footOf(a);
  const bf = footOf(b);
  return (
    a.gx < b.gx + bf[0] &&
    b.gx < a.gx + af[0] &&
    a.gy < b.gy + bf[1] &&
    b.gy < a.gy + af[1]
  );
}

/** Connected furniture footprints for the floor-plan editor. Coordinates are
 *  expanded to every touched tile because placements may sit on half-steps.
 *  Keeping each placement intact lets the UI draw a bed as one 2x3 block
 *  instead of six unrelated occupancy marks. */
export function occupiedIsoFootprints(placements = [], size = {}) {
  const maxX = Number.isFinite(size.w) ? size.w : Infinity;
  const maxY = Number.isFinite(size.d) ? size.d : Infinity;
  return placements.flatMap((placement, index) => {
    const item = ISO_ITEMS[placement.item];
    if (!item || item.wall) return [];
    const [fw, fd] = footOf(placement);
    const x0 = Math.max(0, Math.floor(placement.gx));
    const y0 = Math.max(0, Math.floor(placement.gy));
    const x1 = Math.min(maxX, Math.ceil(placement.gx + fw));
    const y1 = Math.min(maxY, Math.ceil(placement.gy + fd));
    if (x1 <= x0 || y1 <= y0) return [];
    return [{
      id: placement.id || `${placement.item}-${index}`,
      item: placement.item,
      label: item.label,
      icon: item.icon,
      x: x0,
      y: y0,
      w: x1 - x0,
      d: y1 - y0,
    }];
  });
}

/** Tile lookup used for warnings and accessible descriptions. Wall decor is
 *  excluded because it hangs above the plan rather than using a floor tile. */
export function occupiedIsoTiles(placements = []) {
  const occupied = new Map();
  for (const footprint of occupiedIsoFootprints(placements)) {
    for (let y = footprint.y; y < footprint.y + footprint.d; y++) {
      for (let x = footprint.x; x < footprint.x + footprint.w; x++) {
        const key = `${x}:${y}`;
        const labels = occupied.get(key) || [];
        if (!labels.includes(footprint.label)) labels.push(footprint.label);
        occupied.set(key, labels);
      }
    }
  }
  return occupied;
}
