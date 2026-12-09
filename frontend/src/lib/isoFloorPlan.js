

// Irregular floors, the full Sims way: a TILE MASK. `mask` is d row-strings
// of w chars ("1" = floor, "0" = void) painted in the panel's floor-plan
// grid; walls and the front lip are computed per tile edge, so ANY drawn
// shape gets correct geometry. A missing mask means a full rectangle (and
// an all-"1" mask normalises back to missing). Legacy corner-cut saves are
// converted to masks on validation.
export const CUT_CORNERS = ["back", "right", "left", "front"];

const fullRow = (w) => "1".repeat(w);

/** The grid-space rectangle a corner cut removes, as {x0,y0,x1,y1}. */
export function cutRect(cut, size) {
  const { w, d } = size;
  switch (cut.corner) {
    case "back":
      return { x0: 0, y0: 0, x1: cut.cw, y1: cut.cd };
    case "right":
      return { x0: w - cut.cw, y0: 0, x1: w, y1: cut.cd };
    case "left":
      return { x0: 0, y0: d - cut.cd, x1: cut.cw, y1: d };
    case "front":
      return { x0: w - cut.cw, y0: d - cut.cd, x1: w, y1: d };
    default:
      return { x0: 0, y0: 0, x1: 0, y1: 0 };
  }
}

/** Is integer tile (x,y) part of the floor? */
export function tileOn(size, x, y) {
  if (x < 0 || y < 0 || x >= size.w || y >= size.d) return false;
  if (!size.mask) return true;
  return size.mask[y]?.[x] === "1";
}

/** Does a footprint cross any user-drawn interior wall segment? */
function crossesPartition(gx, gy, foot, size) {
  if (!Array.isArray(size.partitions) || !size.partitions.length) return false;
  const right = gx + foot[0];
  const front = gy + foot[1];
  for (const key of size.partitions) {
    if (typeof key !== "string") continue;
    const [plane, atRaw, fromRaw, extra] = key.split(":");
    const at = Number(atRaw);
    const from = Number(fromRaw);
    if (extra !== undefined || !Number.isInteger(at) || !Number.isInteger(from)) continue;
    if (plane === "gy") {
      if (gy < at && front > at && gx < from + 1 && right > from) return true;
    } else if (plane === "gx") {
      if (gx < at && right > at && gy < from + 1 && front > from) return true;
    }
  }
  return false;
}

/** Is a whole footprint on floor and clear of drawn interior walls? */
export function footprintFree(gx, gy, foot, size) {
  if (gx < 0 || gy < 0 || gx + foot[0] > size.w || gy + foot[1] > size.d) return false;
  const x1 = Math.ceil(gx + foot[0]) - 1;
  const y1 = Math.ceil(gy + foot[1]) - 1;
  for (let x = Math.floor(gx); x <= x1; x++) {
    for (let y = Math.floor(gy); y <= y1; y++) {
      if (!tileOn(size, x, y)) return false;
    }
  }
  return !crossesPartition(gx, gy, foot, size);
}

/** Front-lip edges (the floor slab's viewer-facing rim) — correct for ANY
 *  mask, including the rim around a hole punched in the middle of the lot.
 *  plane "gy": along a gy line at `at`, spanning gx from→to; "gx" mirrored. */
export function lipRuns(size) {
  const runs = [];
  for (let y = 0; y <= size.d; y++) {
    let start = null;
    for (let x = 0; x <= size.w; x++) {
      const edge = x < size.w && tileOn(size, x, y - 1) && !tileOn(size, x, y);
      if (edge && start === null) start = x;
      if (!edge && start !== null) {
        runs.push({ plane: "gy", at: y, from: start, to: x });
        start = null;
      }
    }
  }
  for (let x = 0; x <= size.w; x++) {
    let start = null;
    for (let y = 0; y <= size.d; y++) {
      const edge = y < size.d && tileOn(size, x - 1, y) && !tileOn(size, x, y);
      if (edge && start === null) start = y;
      if (!edge && start !== null) {
        runs.push({ plane: "gx", at: x, from: start, to: y });
        start = null;
      }
    }
  }
  return runs;
}

/** Consecutive lines sharing a wall position merge into one plane. */
function mergeWallRuns(line, plane, len) {
  const runs = [];
  let start = 0;
  while (start < len) {
    if (line[start] === null) {
      start++;
      continue;
    }
    let end = start + 1;
    while (end < len && line[end] === line[start]) end++;
    runs.push({ plane, at: line[start], from: start, to: end });
    start = end;
  }
  return runs;
}

/**
 * Wall planes to draw, farthest first — the lot's BACK SILHOUETTE only: the
 * first floor tile you meet walking away from the camera along each column
 * (gy walls) and row (gx walls).
 *
 * This used to wall EVERY far-facing edge, which is wrong the moment a floor
 * plan isn't a rectangle. A wall's face is visible through the void it faces,
 * and it stands 118px tall — so a notch painted anywhere but the true back
 * raised a full-height slab through the middle of the room, with only a tile's
 * worth of floor behind it to hide the bottom. Walls belong where there is
 * nothing behind them; a hole in the floor is a hole, and its near rim
 * (`lipRuns`) is all you can actually see of it from here.
 */
export function wallRuns(size) {
  const backY = [];
  for (let x = 0; x < size.w; x++) {
    let y = 0;
    while (y < size.d && !tileOn(size, x, y)) y++;
    backY[x] = y < size.d ? y : null; // a column with no floor gets no wall
  }
  const backX = [];
  for (let y = 0; y < size.d; y++) {
    let x = 0;
    while (x < size.w && !tileOn(size, x, y)) x++;
    backX[y] = x < size.w ? x : null;
  }
  return [
    ...mergeWallRuns(backY, "gy", size.w),
    ...mergeWallRuns(backX, "gx", size.d),
  ].sort((a, b) => a.at - b.at);
}

/** Full-height walls define the room's two original back axes. A later step
 *  in an asymmetric silhouette is a cutaway edge: keeping it low prevents a
 *  recessed wing from becoming a second facade that appears to fall into the
 *  surrounding void. */
export function exteriorWallHeight(run, fullHeight) {
  return run.at > 0 ? Math.min(fullHeight, 48) : fullHeight;
}

/** One user-drawn interior wall unit. `gy:at:from` spans one tile along gx;
 *  `gx:at:from` spans one tile along gy. Outer walls remain environment
 *  architecture, so partitions are restricted to lines strictly inside the
 *  floor and require floor on both sides. */
export const partitionKey = (plane, at, from) => `${plane}:${at}:${from}`;

export function normalizePartitions(raw, size) {
  if (!Array.isArray(raw)) return [];
  const clean = new Set();
  for (const value of raw) {
    if (typeof value !== "string") continue;
    const [plane, atRaw, fromRaw, extra] = value.split(":");
    if (extra !== undefined || !["gx", "gy"].includes(plane)) continue;
    const at = Number(atRaw);
    const from = Number(fromRaw);
    if (!Number.isInteger(at) || !Number.isInteger(from)) continue;
    const valid =
      plane === "gy"
        ? at > 0 && at < size.d && from >= 0 && from < size.w &&
          tileOn(size, from, at - 1) && tileOn(size, from, at)
        : at > 0 && at < size.w && from >= 0 && from < size.d &&
          tileOn(size, at - 1, from) && tileOn(size, at, from);
    if (valid) clean.add(partitionKey(plane, at, from));
  }
  return [...clean].sort();
}

/** Merge adjacent wall units into planes so a long drawn wall is one SVG
 * polygon rather than one polygon per floor cell. */
export function partitionRuns(size) {
  const units = normalizePartitions(size.partitions, size).map((key) => {
    const [plane, at, from] = key.split(":");
    return { plane, at: Number(at), from: Number(from) };
  });
  const groups = new Map();
  for (const unit of units) {
    const key = `${unit.plane}:${unit.at}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(unit.from);
  }
  const runs = [];
  for (const [key, values] of groups) {
    const [plane, atRaw] = key.split(":");
    const sorted = [...values].sort((a, b) => a - b);
    let start = sorted[0];
    let end = start + 1;
    for (const from of sorted.slice(1)) {
      if (from === end) end += 1;
      else {
        runs.push({ plane, at: Number(atRaw), from: start, to: end, partition: true });
        start = from;
        end = from + 1;
      }
    }
    if (start !== undefined) {
      runs.push({ plane, at: Number(atRaw), from: start, to: end, partition: true });
    }
  }
  return runs.sort((a, b) => a.at - b.at || a.from - b.from);
}

/** Renderable interior architecture. Solid wall units merge independently
 * from passable arch units, so dragging the Arch tool across several edges
 * produces one generous opening instead of a row of narrow arches. */
export function partitionPieces(size) {
  const arches = normalizePartitions(size.arches, size);
  const archSet = new Set(arches);
  const walls = partitionRuns({
    ...size,
    partitions: normalizePartitions(size.partitions, size).filter((key) => !archSet.has(key)),
  });
  const archRuns = partitionRuns({ ...size, partitions: arches }).map((run) => ({
    ...run,
    arch: true,
  }));
  return [...walls, ...archRuns].sort(
    (a, b) => a.at - b.at || a.from - b.from || Number(a.arch) - Number(b.arch)
  );
}

/** The longest wall run sitting on the ORIGINAL wall line (gy 0 for the
 *  right wall, gx 0 for the left) — where wall items may slide. */
export function wallSegment(side, size) {
  const plane = side === "right" ? "gy" : "gx";
  const candidates = wallRuns(size).filter((r) => r.plane === plane && r.at === 0);
  if (!candidates.length) return { from: 0, to: 0 };
  return candidates.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
}

/** Coerce a mask into d rows × w chars of 0/1, or undefined for full floor. */
export function normalizeMask(raw, w, d) {
  if (!Array.isArray(raw)) return undefined;
  const rows = [];
  let anyOn = false;
  let anyOff = false;
  for (let y = 0; y < d; y++) {
    const src = typeof raw[y] === "string" ? raw[y] : "";
    let row = "";
    for (let x = 0; x < w; x++) {
      const on = src[x] !== "0";
      row += on ? "1" : "0";
      if (on) anyOn = true;
      else anyOff = true;
    }
    rows.push(row);
  }
  if (!anyOn) return undefined; // an all-void floor is no floor at all
  return anyOff ? rows : undefined;
}

/** Legacy corner-cut saves → the equivalent mask. */
export function cutsToMask(cuts, w, d) {
  if (!Array.isArray(cuts) || !cuts.length) return undefined;
  const rows = Array.from({ length: d }, () => fullRow(w).split(""));
  for (const c of cuts) {
    if (!c || !CUT_CORNERS.includes(c.corner)) continue;
    const r = cutRect({ ...c, cw: Number(c.cw) || 0, cd: Number(c.cd) || 0 }, { w, d });
    for (let y = Math.max(0, r.y0); y < Math.min(d, r.y1); y++) {
      for (let x = Math.max(0, r.x0); x < Math.min(w, r.x1); x++) {
        rows[y][x] = "0";
      }
    }
  }
  return normalizeMask(rows.map((r) => r.join("")), w, d);
}
