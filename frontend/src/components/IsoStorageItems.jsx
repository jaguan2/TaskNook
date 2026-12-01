import { SKEW, TILE_W, project, isoBox, floorPatch } from '../lib/iso';
import { tinted } from '../lib/tint';
import { SoftBox, TintedBox } from './IsoItemPrimitives';
import { Planks } from './IsoFurnitureItems';

/** Leaning rails meet three solid shelves; the upper boards are shallower. */
export function LadderShelf() {
  const H = 62;
  const rail = (gx) => {
    const foot = project(gx, 0.48);
    const footEnd = project(gx + 0.08, 0.48);
    const crown = project(gx, 0.06);
    const crownEnd = project(gx + 0.08, 0.06);
    const side = project(gx + 0.08, 0.42);
    const crownSide = project(gx + 0.08, 0);
    return <g key={gx}>
      <polygon points={`${foot.x},${foot.y} ${footEnd.x},${footEnd.y} ${crownEnd.x},${crownEnd.y - H} ${crown.x},${crown.y - H}`}
        style={tinted("#a87f5f")} />
      <polygon points={`${footEnd.x},${footEnd.y} ${side.x},${side.y} ${crownSide.x},${crownSide.y - H} ${crownEnd.x},${crownEnd.y - H}`}
        style={tinted("#a87f5f")} />
      <polygon points={`${footEnd.x},${footEnd.y} ${side.x},${side.y} ${crownSide.x},${crownSide.y - H} ${crownEnd.x},${crownEnd.y - H}`}
        fill="#000" opacity="0.25" />
    </g>;
  };
  const bowl = project(0.48, 0.16);
  return <g>
    {rail(0.03)}
    {rail(0.79)}
    {[12, 29, 46].map((height) => {
      const depth = 0.48 - height / H * 0.42;
      return <g key={height} transform={`translate(0,${-height})`}>
        <TintedBox gx={0.07} gy={0.035} dx={0.76} dy={depth} h={2.4}
          fallback="#b58c6a" dark={0.28} mid={0.13} />
      </g>;
    })}
    {/* Contents share the boards' real top heights, with air around them. */}
    <g transform="translate(0,-48.4)">
      {[[0.18, 8, "#85927c"], [0.33, 9, "#b48979"], [0.48, 7, "#c1ad85"]].map(([gx, height, fill]) =>
        <TintedBox key={gx} gx={gx} gy={0.065} dx={0.11} dy={0.11} h={height}
          fallback={fill} tint={false} dark={0.22} mid={0.1} />)}
    </g>
    <g transform={`translate(${bowl.x},${bowl.y - 31.4})`}>
      <path d="M-3.5 -4 Q-3.7 0 -1.3 0.8 L1.3 0.8 Q3.7 0 3.5 -4 Z" fill="#a7b5aa" />
      <ellipse cy="-4" rx="3.5" ry="1.5" fill="#d7ddd1" />
      <ellipse cy="-4" rx="2.6" ry="0.9" fill="#536758" />
    </g>
    <g transform="translate(0,-14.4)">
      <SoftBox gx={0.2} gy={0.1} dx={0.47} dy={0.23} h={2.6}
        fallback="#d5c8af" tint={false} radius={0.06} />
      <g transform="translate(0,-2.6)">
        <SoftBox gx={0.22} gy={0.1} dx={0.43} dy={0.22} h={2}
          fallback="#e2d8c3" tint={false} radius={0.05} />
      </g>
    </g>
  </g>;
}

/** A vertical plank face, expressed between two projected floor corners. */
function plankFace(a, b, bottom, top) {
  return `${a.x},${a.y - top} ${b.x},${b.y - top} ${b.x},${b.y - bottom} ${a.x},${a.y - bottom}`;
}

function SlattedCrate({ gx, gy, w, d, h, lid = false }) {
  const { A, B, C, D } = isoBox(gx, gy, w, d, h).corners;
  const paint = tinted("#b68b5e");
  const boards = [0.6, h * 0.38, h * 0.73];
  const faces = [[A, B, 0.3], [A, D, 0.38], [D, C, 0.1], [B, C, 0.24]];
  return <g>
    <TintedBox gx={gx} gy={gy} dx={w} dy={d} h={2} fallback="#b68b5e" dark={0.3} mid={0.15} />
    <polygon points={floorPatch(gx + 0.06, gy + 0.06, w - 0.12, d - 0.12)}
      transform="translate(0,-2)" fill="#000" opacity="0.5" />
    {faces.map(([from, to, shade], face) => <g key={face}>
      {boards.map((bottom) => <g key={bottom}>
        <polygon points={plankFace(from, to, bottom, bottom + 2.7)} style={paint} />
        <polygon points={plankFace(from, to, bottom, bottom + 2.7)} fill="#000" opacity={shade} />
      </g>)}
    </g>)}
    {/* Separate corner battens hold the slats; the gaps stay genuinely open. */}
    {[[gx, gy], [gx + w - 0.065, gy], [gx, gy + d - 0.065], [gx + w - 0.065, gy + d - 0.065]].map(([x, y]) =>
      <TintedBox key={`${x},${y}`} gx={x} gy={y} dx={0.065} dy={0.065} h={h}
        fallback="#b68b5e" dark={0.28} mid={0.13} />)}
    <g transform={`translate(0,${-h})`}>
      {lid ? [0, 1, 2].map((board) =>
        <TintedBox key={board} gx={gx + board * w / 3} gy={gy}
          dx={w / 3 - 0.018} dy={d} h={1.4} fallback="#b68b5e" dark={0.28} mid={0.13} />)
        : <>
          <polygon points={floorPatch(gx, gy, w, 0.055)} style={paint} />
          <polygon points={floorPatch(gx, gy + d - 0.055, w, 0.055)} style={paint} />
          <polygon points={floorPatch(gx, gy, 0.055, d)} style={paint} />
          <polygon points={floorPatch(gx + w - 0.055, gy, 0.055, d)} style={paint} />
        </>}
    </g>
  </g>;
}

/** A packed lower crate supports an open, slightly smaller upper crate. */
export function Crates() {
  return <g>
    <SlattedCrate gx={0} gy={0} w={0.8} d={0.7} h={14.6} lid />
    <g transform="translate(0,-16)">
      <SlattedCrate gx={0.08} gy={0.06} w={0.62} d={0.56} h={14} />
    </g>
  </g>;
}

/** Bound wicker, an inset opening and one soft cloth, rather than a cylinder. */
export function Basket() {
  const c = project(0.3, 0.3);
  const paint = tinted("#b58b58");
  const body = "M-11 -17 Q-10.5 -7 -8.5 -1 Q0 3.7 8.5 -1 Q10.5 -7 11 -17 Z";
  return <g transform={`translate(${c.x},${c.y})`}>
    <ellipse cy="-0.3" rx="8.5" ry="3.9" fill="#000" opacity="0.22" />
    <path d={body} style={paint} />
    <path d="M4 -16 Q8 -9 5.5 0.3 Q8 0.4 8.5 -1 Q10.5 -7 11 -17 Z" fill="#000" opacity="0.19" />
    {/* A few broad bands suggest wicker at room scale; no dense weave grid. */}
    {[-13, -9, -5].map((y) => <path key={y}
      d={`M${y === -5 ? -9 : -10} ${y} Q0 ${y + 5} ${y === -5 ? 9 : 10} ${y}`}
      fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.27" />)}
    <path d="M-6 -16 Q-7 -8 -5 -1 M0 -16 L0 1.3 M6 -16 Q7 -8 5 -1"
      fill="none" stroke="#000" strokeWidth="0.9" opacity="0.16" />
    <ellipse cy="-17" rx="11" ry="5" style={paint} />
    <ellipse cy="-17" rx="8.8" ry="3.4" fill="#000" opacity="0.65" />
    <path d="M-10 -16 Q0 -10 10 -16" fill="none" stroke="#fff" strokeWidth="1.5" opacity="0.3" />
    <path d="M3 -12.4 Q6 -10.3 8 -12.4" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
    <path d="M-6 -18 Q-8 -21 -4 -23 Q0 -24 3 -20 Q5 -17 2 -16 L0 -10 Q-2 -8 -4 -11 L-4 -16 Z" fill="#e9e0cd" />
    <path d="M-4 -20 Q-2 -17 -4 -16 M-1 -19 Q1 -16 -1 -11" fill="none" stroke="#000" strokeWidth="0.9" strokeLinecap="round" opacity="0.18" />
  </g>;
}

export function Bookshelf() {
  const front = project(0, 0.7);
  const wood = tinted("#a87f5f");
  const books = [
    [3.5, -79, 4.5, 21, "#728f79"], [8.5, -82, 3.5, 24, "#ba7774"],
    [12.5, -77, 5, 19, "#7c7897"], [18, -80, 3, 22, "#bd9655"],
    [22, -75, 4, 17, "#778ca0"],
    [4, -51, 4, 18, "#bd9655"], [8.5, -54, 5, 21, "#778ca0"],
    [14, -49, 3.5, 16, "#ba7774"],
  ];
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={1.5} dy={0.7} h={86}
        fallback="#a87f5f" dark={0.32} mid={0.13} />
      <g transform={`translate(${front.x}, ${front.y}) skewY(${SKEW})`}>
        {/* A continuous inset gives the shelves real depth. Rails and books
            sit in front of this shadow, rather than on a solid cabinet face. */}
        <rect x="2" y="-82" width="32" height="75" rx="0.8" fill="#000" opacity="0.26" />
        <rect x="2" y="-82" width="2" height="75" fill="#000" opacity="0.14" />
        {[[-82, 1.5], [-56, 3], [-31, 3], [-9, 3]].map(([y, h]) => (
          <g key={y}>
            <rect x="2" y={y + h} width="32" height="2" fill="#000" opacity="0.22" />
            <rect x="2" y={y} width="32" height={h} style={wood} />
            <path d={`M2 ${y} H34`} stroke="#fff" strokeWidth="0.7" opacity="0.2" />
          </g>
        ))}
        {books.map(([x, y, w, h, color], i) => (
          <g key={i}>
            <rect x={x + 0.6} y={y + 1} width={w} height={h} rx="0.6" fill="#000" opacity="0.18" />
            <rect x={x} y={y} width={w} height={h} rx="0.6" fill={color} />
            <path d={`M${x + 0.7} ${y + 2} v${h - 4}`} stroke="#fff" opacity="0.14" strokeWidth="0.6" />
            <path d={`M${x + 0.7} ${y + 4} h${w - 1.4}`} stroke="#f3e6ca" opacity="0.55" strokeWidth="1.1" />
          </g>
        ))}
        <g transform="rotate(12 29 -58)">
          <rect x="27" y="-77" width="4" height="19" rx="0.7" fill="#ba7774" />
          <path d="M27.7 -73 h2.6" stroke="#f3e6ca" strokeWidth="1" opacity="0.55" />
        </g>
        {/* Stacked books and a small ceramic pot interrupt the upright rhythm. */}
        <rect x="20" y="-36" width="12" height="2.6" rx="0.6" fill="#728f79" />
        <rect x="21" y="-38.6" width="10" height="2.6" rx="0.6" fill="#bd9655" />
        <rect x="22" y="-41.2" width="10" height="2.6" rx="0.6" fill="#ba7774" />
        <path d="M24 -49 h6 l-1 5 h-4 z" fill="#d9c4a2" />
        <path d="M26 -49 q-4 -7 -6 -5 q1 5 6 5 M27 -49 q-1 -8 3 -8 q2 5 -3 8" fill="#728f79" />
        {/* A linen storage basket makes the lower bay a different material. */}
        <rect x="4" y="-24" width="17" height="13" rx="1.7" fill="#c7aa83" />
        <rect x="4" y="-24" width="17" height="2.3" rx="0.7" fill="#e4cba5" />
        <path d="M6 -18 h13 M6 -14 h13" stroke="#816c58" strokeWidth="0.8" opacity="0.26" />
        <rect x="10" y="-20" width="5" height="2.2" rx="1" fill="#786454" />
        <rect x="25" y="-23" width="4" height="12" rx="0.6" fill="#7c7897" />
        <rect x="29.5" y="-26" width="3.5" height="15" rx="0.6" fill="#728f79" />
      </g>
    </g>
  );
}

// ---- upholstery (hand-drawn again, on purpose) -------------------------- //
// These three came back from the Kenney kit to SVG. The kit's renders are
// TRUE isometric (base-diamond ratio 0.5774) while this room is 2:1 dimetric
// (0.5), so every PNG sat on a base ~15% taller than the tile beneath it and
// never quite landed on the grid; they also blurred the moment the camera
// zoomed, and a PNG can't take `--tint` (hence 30 pre-shaded colourway files
// for what is now just "any colour you like"). Drawing them from project()
// fixes all three at once — correct on the grid by construction, sharp at any
// zoom, tintable.
//
// Every part is a real VOLUME — three faces at three values, stacked by
// translating up by the height of whatever it rests on. The first attempt
// drew soft flat pads instead, and a stack of flat pads reads as cards lying
// on the floor, not as furniture (user feedback, and they were right).
// What makes these read: a headboard far taller than the foot, a mattress
// inset so the frame shows as a lip, a duvet drawn from the FRAME up and
// wider than the mattress so it drapes over the edge, cushions inset from the
// arms, and legs leaving a shadow gap under the frame.

/** Drawer fronts on a carcass's front-left face. The skew is what turns a
 *  flat rect into something lying on that plane — same trick as the books. */
function Drawers({ gx, gy, dy, width, rows, top, height, gap = 2 }) {
  const o = project(gx, gy + dy);
  return (
    <g transform={`translate(${o.x}, ${o.y}) skewY(${SKEW})`}>
      {Array.from({ length: rows }, (_, i) => {
        const y = top + i * (height + gap);
        return (
          <g key={i}>
            <rect x="2" y={y} width={width - 4} height={height} rx="1.2" fill="#000" opacity="0.14" />
            <rect x="3" y={y + 1} width={width - 6} height={height - 2} rx="0.7"
              fill="#fff3e0" opacity="0.06" />
            <path d={`M3 ${y + height - 1} h${width - 6}`} fill="none"
              stroke="#fff3e0" strokeWidth="0.7" opacity="0.16" />
            <rect
              x={width / 2 - 3}
              y={y + height / 2 - 0.75}
              width="6"
              height="1.5"
              rx="0.75"
              fill="#d0b27b"
              opacity="0.8"
            />
          </g>
        );
      })}
    </g>
  );
}

export function Nightstand() {
  const W = 0.7;
  const D = 0.7;
  const H = 24;
  return (
    <g>
      <TintedBox gx={0.04} gy={0.04} dx={W - 0.08} dy={D - 0.08} h={H} fallback="#a87f5f" dark={0.34} mid={0.2} />
      <Drawers gx={0.04} gy={0.04} dy={D - 0.08} width={(W - 0.08) * (TILE_W / 2)} rows={2} top={-H + 3} height={8} />
      {/* grain seams on the top — flat marks only, so the `surface` height in
          the catalog still matches where stacked items land */}
      <g transform={`translate(0,${-H})`}>
        <Planks w={W - 0.08} d={D - 0.08} n={2} />
      </g>
    </g>
  );
}

/** Open shelving: no doors, so the recess and what's ON the shelves is the
 *  whole read. */
export function Shelf() {
  const W = 1;
  const D = 0.5;
  const H = 54;
  const face = W * (TILE_W / 2);
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H} fallback="#a87f5f" dark={0.34} mid={0.2} />
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        <rect x="2" y={-H + 2.5} width={face - 4} height={H - 5} fill="#000" opacity="0.2" />
        {[-40, -26, -12].map((y) => (
          <rect key={y} x="2" y={y} width={face - 4} height="2.2" style={tinted("#a87f5f")} />
        ))}
        <rect x="4" y="-52" width="3.4" height="10" rx="0.6" fill="#7faf8f" />
        <rect x="8" y="-53" width="3.4" height="11" rx="0.6" fill="#e8a3a8" />
        <rect x="12" y="-51" width="3.4" height="9" rx="0.6" fill="#9b8bd6" />
        <rect x="4" y="-38" width="3.4" height="10" rx="0.6" fill="#e8b04b" />
        <path d="M12 -28 L11 -34 Q15 -36 19 -34 L18 -28 Z" fill="#cbbda0" />
        <path d="M12 -33 h6" stroke="#fff3e0" strokeWidth="0.8" opacity="0.5" />
        <rect x="4" y="-23" width="10" height="9" rx="1" fill="#bba684" />
        <rect x="7" y="-21" width="4" height="1.4" rx="0.5" fill="#765e47" />
        <path d="M5 -18 h8 M5 -15 h8" stroke="#e7d6b9" strokeWidth="0.65" opacity="0.5" />
        <path d="M16 -14 q-3 -8 0 -10 q3 2 0 10 z" fill="#3f7f63" />
      </g>
    </g>
  );
}

/** A nursery-style merchandise rack: open timber frame, three shallow trays,
 * and enough different leaf silhouettes to read as inventory at room scale.
 * The plants are built into the fixture deliberately—placing twelve separate
 * pots on one rack would cost twelve scene nodes, twelve drag targets, and a
 * lot of fiddly overlap for something users expect to move as one display. */
export function PlantShelf() {
  const W = 1.5;
  const D = 0.6;
  const H = 68;
  const levels = [13, 34, 55];
  const pots = [
    [3, -15, "#c96f52", "round"], [14, -15, "#d6a55f", "spike"], [26, -15, "#8d7897", "round"],
    [6, -36, "#d49a7a", "trail"], [19, -36, "#b86755", "round"], [29, -36, "#d6a55f", "spike"],
    [4, -57, "#8d7897", "spike"], [16, -57, "#c96f52", "round"], [28, -57, "#d49a7a", "trail"],
  ];

  return (
    <g>
      {levels.map((lift) => (
        <g key={lift} transform={`translate(0,${-lift})`}>
          <TintedBox gx={0} gy={0} dx={W} dy={D} h={3} fallback="#7c664d" dark={0.38} mid={0.22} />
        </g>
      ))}
      {[0.04, W - 0.12].map((gx) =>
        [0.04, D - 0.12].map((gy) => (
          <TintedBox
            key={`${gx}-${gy}`}
            gx={gx}
            gy={gy}
            dx={0.08}
            dy={0.08}
            h={H}
            fallback="#695943"
            dark={0.42}
            mid={0.25}
          />
        ))
      )}
      <g transform={`translate(${project(0, D).x},${project(0, D).y}) skewY(${SKEW})`}>
        {pots.map(([x, base, color, leaf]) => (
          <g key={`${x}-${base}`}>
            <path d={`M${x} ${base - 7} h7 l-1 7 h-5 z`} fill={color} />
            <path d={`M${x} ${base - 7} h7 l-0.35 2 h-6.3 z`} fill="#fff" opacity="0.13" />
            <rect x={x - 0.5} y={base - 8.5} width="8" height="2.2" rx="0.7" fill={color} />
            {leaf === "spike" ? (
              <>
                <path d={`M${x + 3.5} ${base - 8} q-4 -12 -1 -15 q4 6 1 15 z`} fill="#3f7655" />
                <path d={`M${x + 4} ${base - 8} q5 -11 7 -8 q0 6 -7 8 z`} fill="#5d936a" />
              </>
            ) : leaf === "trail" ? (
              <>
                <path d={`M${x + 3.5} ${base - 8} q-1 -11 4 -13 q4 5 -4 13 z`} fill="#4f8f6a" />
                <path d={`M${x + 6} ${base - 7} q6 3 4 10 q-5 -1 -4 -10 z`} fill="#6ba878" />
              </>
            ) : (
              <>
                <ellipse cx={x + 1.5} cy={base - 13} rx="3" ry="6" fill="#4f8f6a" transform={`rotate(-35 ${x + 1.5} ${base - 13})`} />
                <ellipse cx={x + 6} cy={base - 14} rx="3" ry="6.5" fill="#6ba878" transform={`rotate(32 ${x + 6} ${base - 14})`} />
                <ellipse cx={x + 3.7} cy={base - 17} rx="3" ry="6" fill="#3f7655" />
              </>
            )}
          </g>
        ))}
      </g>
    </g>
  );
}

// Shelf contents use the same front-face coordinates in standing and wall
// furniture. Broad spine bands and cream page blocks survive room-scale zoom.
export function ShelfBooks({ x, base, stacked = false }) {
  return (
    <g transform={`translate(${x},${base})`}>
      {stacked ? (
        <>
          <rect x="0" y="-4" width="13" height="4" rx="0.5" fill="#668b79" />
          <rect x="1" y="-3" width="11" height="1.7" fill="#eadbc1" />
          <rect x="2" y="-8" width="12" height="4" rx="0.5" fill="#b57958" />
          <rect x="3" y="-7" width="10" height="1.7" fill="#eadbc1" />
        </>
      ) : (
        [[0, 12, "#668b79"], [4.8, 14, "#c6a56a"], [9.5, 11, "#a77660"]].map(([bx, h, color]) => (
          <g key={bx}>
            <rect x={bx} y={-h} width="4" height={h} rx="0.5" fill={color} />
            <path d={`M${bx + 0.8} ${-h + 3} h2.4 M${bx + 0.8} -2 h2.4`} stroke="#f3e6cd" strokeWidth="0.7" opacity="0.65" />
          </g>
        ))
      )}
    </g>
  );
}

export function ShelfVine({ x, base }) {
  return (
    <g transform={`translate(${x},${base})`}>
      <path d="M-4 -8 h8 l-1 8 h-6 z" fill="#bd805d" />
      <ellipse cy="-8" rx="4" ry="1.6" fill="#694d3d" />
      <g transform="translate(0,-8)">
        <g className="shelf-vine-sway">
          <g transform="translate(0,8)">
            <path d="M0 -8 q-3 -7 -6 -5 q-1 5 6 5 M0 -8 q0 -9 4 -8 q4 4 -4 8" fill="#698e5a" />
            <path d="M1 -9 C8 -9 9 0 7 7 S9 17 12 19" fill="none" stroke="#567a4c" strokeWidth="1.1" />
            <path d="M6 -5 q8 -2 6 4 q-5 2 -6 -4 M8 2 q-8 -3 -6 3 q4 3 6 -3 M7 9 q8 -2 6 4 q-5 2 -6 -4 M9 16 q-7 -2 -5 3 q4 2 5 -3" fill="#759b63" />
          </g>
        </g>
      </g>
    </g>
  );
}

// The wide sibling of Bookshelf, in the same idiom: a carcass with the books
// drawn on its front face through the skew, which is what gives it depth
// without needing a second drawing.
export function Bookcase() {
  const W = 2;
  const D = 0.6;
  const H = 58;
  const SHELVES = [-40, -23, -6];
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H} fallback="#a87f5f" dark={0.34} mid={0.2} />
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        {/* the recessed interior, so the carcass reads as having a front */}
        <rect x="2.5" y={-H + 3} width="43" height={H - 6} fill="#000" opacity="0.16" />
        <ShelfBooks x={5} base={-40} />
        <ShelfBooks x={25} base={-40} stacked />
        <ShelfBooks x={5} base={-23} stacked />
        {/* A ceramic bowl, then a linen basket: useful gaps between books. */}
        <path d="M28 -30 h13 q-1 7 -6.5 7 q-5.5 0 -6.5 -7" fill="#d5bca1" />
        <ellipse cx="34.5" cy="-30" rx="6.5" ry="1.7" fill="#897059" />
        <rect x="5" y="-18" width="18" height="12" rx="1.4" fill="#c4ad87" />
        <path d="M5 -15 h18 M5 -9 h18" stroke="#8f7657" strokeWidth="1" opacity="0.5" />
        <rect x="10" y="-15" width="8" height="3" rx="1" fill="#6d5847" />
        <ShelfBooks x={28} base={-6} />
        {SHELVES.map((y) => (
          <g key={y}>
            <rect x="2.5" y={y} width="43" height="2.6" style={tinted("#a87f5f")} />
            <path d={`M2.5 ${y + 0.4} h43`} stroke="#fff" strokeWidth="0.7" opacity="0.18" />
          </g>
        ))}
      </g>
    </g>
  );
}

export function SideTable() {
  const W = 1.2;
  const D = 0.5;
  const H = 25;
  return (
    <g>
      <TintedBox gx={0.05} gy={0.05} dx={W - 0.1} dy={D - 0.1} h={H} fallback="#a87f5f" dark={0.34} mid={0.2} />
      <Drawers gx={0.05} gy={0.05} dy={D - 0.1} width={(W - 0.1) * (TILE_W / 2)} rows={2} top={-H + 3} height={8} />
      <g transform={`translate(0,${-H})`}>
        <TintedBox gx={0} gy={0} dx={W} dy={D} h={3} fallback="#b58c6a" dark={0.28} mid={0.15} />
        <g transform="translate(0,-3)">
          <Planks w={W} d={D} n={2} />
        </g>
      </g>
    </g>
  );
}

// ---- new decor ---------------------------------------------------------- //
// Storage, seating and the small stuff a room needs to look lived in. All of
// it draws from the same vocabulary as everything above: TintedBox volumes,
// ellipses for anything round, and the skewY(SKEW) group for detail that has
// to lie on a front face.

export function Wardrobe() {
  const W = 1.2;
  const D = 0.7;
  const H = 84;
  const face = W * TILE_W / 2;
  return <g>
    {[[0.06, 0.08], [W - 0.18, 0.08], [0.06, D - 0.18], [W - 0.18, D - 0.18]].map(([gx, gy]) => (
      <TintedBox key={`${gx}-${gy}`} gx={gx} gy={gy} dx={0.12} dy={0.12} h={4}
        fallback="#6b4a39" tint={false} dark={0.36} mid={0.18} />
    ))}
    <g transform="translate(0,-4)">
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H - 4} fallback="#8f5d49" dark={0.36} mid={0.2} />
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        <rect y={-H + 4} width={face} height="3.5" fill="#fff3e0" opacity="0.14" />
        {[1.5, face / 2 + 0.5].map((x, i) => <g key={x}>
          <rect x={x} y="-74" width={face / 2 - 2} height="61" rx="1" fill="#221638" opacity="0.15" />
          {[-70, -43].map((y) => <g key={y}>
            <rect x={x + 1.8} y={y} width={face / 2 - 5.6} height="23" rx="0.7" fill="#000" opacity="0.1" />
            <path d={`M${x + 2.2} ${y + 22} h${face / 2 - 6.4}`} fill="none" stroke="#fff3e0" strokeWidth="0.75" opacity="0.18" />
          </g>)}
          <rect x={i ? x + 1.5 : x + face / 2 - 4.5} y="-46" width="1.1" height="7" rx="0.55" fill="#d0b27b" />
          {[-64, -24].map((y) => <rect key={y} x={i ? x + face / 2 - 3 : x + 0.7}
            y={y} width="1.1" height="3" rx="0.4" fill="#d0b27b" opacity="0.75" />)}
        </g>)}
        <rect x="2" y="-11" width={face - 4} height="8" rx="1" fill="#000" opacity="0.14" />
        <rect x={face / 2 - 3} y="-7.5" width="6" height="1.3" rx="0.6" fill="#d0b27b" />
      </g>
    </g>
  </g>;
}

export function Dresser() {
  const W = 1.6;
  const D = 0.6;
  const H = 34;
  return <g>
    {[[0.06, 0.06], [W - 0.18, 0.06], [0.06, D - 0.18], [W - 0.18, D - 0.18]].map(([gx, gy]) => (
      <TintedBox key={`${gx}-${gy}`} gx={gx} gy={gy} dx={0.12} dy={0.12} h={3}
        fallback="#6b4a39" tint={false} dark={0.36} mid={0.18} />
    ))}
    <g transform="translate(0,-3)">
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H - 3} fallback="#a87f5f" dark={0.34} mid={0.2} />
      <Drawers gx={0} gy={0} dy={D} width={W * TILE_W / 2} rows={3} top={-H + 6} height={7.5} />
    </g>
    <g transform={`translate(0,${-H})`}><Planks w={W} d={D} n={2} /></g>
  </g>;
}

// ---- cosmetics ---------------------------------------------------------- //
// Small things whose only job is to make a room feel occupied. Most are
// under a tile across, so they lean on ONE recognisable shape each rather
// than on detail that would vanish.

export function CoatRack() {
  const c = project(0.25, 0.25);
  const H = 68;
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="0" rx="8" ry="4" style={tinted("#6b4a39")} />
      <ellipse cx="0" cy="0" rx="8" ry="4" fill="#000" opacity="0.32" />
      <rect x="-1.4" y={-H} width="2.8" height={H} style={tinted("#6b4a39")} />
      <rect x="-1.4" y={-H} width="2.8" height={H} fill="#000" opacity="0.15" />
      {[-1, 1].map((s) => (
        <line
          key={s}
          x1="0"
          y1={-H + 4}
          x2={s * 7}
          y2={-H + 9}
          style={{ stroke: "var(--tint, #6b4a39)" }}
          strokeWidth="2"
          strokeLinecap="round"
        />
      ))}
      {/* a coat and a scarf, because an empty rack is a pole */}
      <path d="M-7 -55 q-5 12 -3 24 l10 0 q2 -12 -2 -24 z" fill="#5b6b9b" />
      <path d="M-7 -55 q-2 12 -1 24 l3 0 q-1 -12 -0.5 -24 z" fill="#000" opacity="0.14" />
      <path d="M6 -57 q4 6 3 13 q-1 7 -4 10 q1 -11 1 -23 z" fill="#e8a3a8" />
    </g>
  );
}

export function VinylCrate() {
  const W = 0.7;
  const D = 0.5;
  const H = 17;
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H} fallback="#8f5d49" dark={0.36} mid={0.2} />
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        <rect x="5" y="-13" width="6.5" height="2.2" rx="1" fill="#221638" opacity="0.5" />
        <path d="M1.5 -6 h13.8" stroke="#221638" strokeWidth="0.8" opacity="0.25" />
      </g>
      {/* sleeves poking out of the top, flicked through */}
      <g transform={`translate(0,${-H})`}>
        {["#e8a3a8", "#5b6b9b", "#e8b04b", "#7faf8f"].map((fill, i) => {
          const p = project(0.14 + i * 0.14, 0.25);
          return (
            <g key={fill} transform={`translate(${p.x}, ${p.y})`}>
              <rect x="-6" y="-9" width="12" height="9" rx="0.6" fill={fill} />
              <rect x="-6" y="-9" width="12" height="9" rx="0.6" fill="#000" opacity={0.08 * i} />
              <circle cy="-4" r="2.7" fill="#f1e3c9" opacity="0.45" />
              <circle cy="-4" r="0.8" fill="#5b463c" opacity="0.65" />
            </g>
          );
        })}
      </g>
    </g>
  );
}
