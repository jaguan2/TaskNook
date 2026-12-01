import { ISO_ITEMS } from './isoCatalog';
import { footOf } from './isoFootprints';

/** A placement's painter's depth: its footprint's FRONT corner. */
export function isoDepth(p) {
  const f = footOf(p);
  return p.gx + f[0] + p.gy + f[1];
}

const placementDepth = (p) => (Number.isFinite(p._depth) ? p._depth : isoDepth(p));

const placementLayer = (p) => {
  // Unknown items are skipped by the renderer — but the SORT runs first, so
  // an unguarded lookup here would throw before that guard gets a chance.
  const item = ISO_ITEMS[p.item];
  if (!item) return 0;
  return item.wall ? -2 : item.layer || 0;
};

/** Painter's order: wall decor first (it hangs behind everything), then flat
 *  rugs, then by the front corner's depth. */
export function sortIso(placements) {
  // `_depth` is a render-time override for something riding ON another item.
  // Depth is the FRONT CORNER, so centring a small thing on a big one puts its
  // corner further back than the host's: a 0.8×0.8 resident on a 2×0.85 sofa
  // scores 4.875 against the sofa's 5.35 and gets drawn behind it — you saw
  // the top of their head over the backrest. The old fix nudged them +0.15
  // toward the viewer, which is only ever enough when the seat is about the
  // person's own size (a stool). Riders now inherit their host's depth plus an
  // epsilon, so they sort just in front of it without moving off the cushion.
  return [...placements].sort(
    (a, b) =>
      placementLayer(a) - placementLayer(b) ||
      placementDepth(a) - placementDepth(b) ||
      String(a.id).localeCompare(String(b.id))
  );
}

/** Put opaque interior walls into the same painter's order as furniture.
 *  A run's near end is its front corner, matching `isoDepth` for an item.
 *  This is the cutaway-room rule: furniture beyond a divider paints first
 *  and is hidden by it, while furniture closer to the viewer paints later. */
export function sortIsoScene(placements, partitions = []) {
  // A long opaque wall cannot have one correct painter depth: its left end
  // may be behind a chair while its right end is in front of another. Split
  // SOLID runs into local one-edge panels for sorting, while metadata tells
  // PartitionWall to draw end strokes only at the original run boundaries.
  // Arches remain merged so one dragged opening keeps one continuous curve.
  const localPartitions = partitions.flatMap((partition) => {
    if (partition.arch || partition.to - partition.from <= 1) return [partition];
    return Array.from({ length: partition.to - partition.from }, (_, index) => ({
      ...partition,
      from: partition.from + index,
      to: partition.from + index + 1,
      segmentStart: index === 0,
      segmentEnd: index === partition.to - partition.from - 1,
    }));
  });
  return [
    ...placements.map((placement) => ({
      kind: "item",
      key: `item:${placement.id}`,
      placement,
      layer: placementLayer(placement),
      depth: placementDepth(placement),
      tie: 1,
    })),
    ...localPartitions.map((partition, index) => ({
      kind: "partition",
      key: `partition:${partition.plane}:${partition.at}:${partition.from}:${index}`,
      partition,
      layer: 0,
      depth: partition.at + partition.to,
      // At an exact depth tie, the item is on the viewer's side of the wall.
      tie: 0,
    })),
  ].sort(
    (a, b) =>
      a.layer - b.layer ||
      a.depth - b.depth ||
      a.tie - b.tie ||
      a.key.localeCompare(b.key)
  );
}
