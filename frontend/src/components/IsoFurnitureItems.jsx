import { SKEW, TILE_W, project, isoBox, floorPatch } from '../lib/iso';
import { tinted } from '../lib/tint';
import { COMPUTER_KEYBOARD, LAPTOP_KEYBOARD } from '../lib/workstations';
import { TintedBox } from './IsoItemPrimitives';

// SVG construction follows the room's 2:1 dimetric projection, stays sharp
// under zoom and supports live material tints. Renderer alternatives and the
// retired raster experiment are recorded in docs/archive/RENDERER-EVALUATION-2026-08-19.md.

// Sprites for the isometric room. Each is drawn for its footprint anchored at
// grid (0,0) — the scene places it with translate(project(gx,gy)), which
// works because the projection is linear. Main materials use
// `var(--tint, <classic colour>)` exactly like the flat room's sprites.

export function Stool() {
  const c = project(0.4, 0.4);
  // A round pouf, not a crate: cheap cylinder (bottom ellipse, straight side
  // band, cushion top) with a stitch ring and a soft sheen.
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-3" rx="16" ry="8" style={tinted("#d98a93")} />
      <ellipse cx="0" cy="-3" rx="16" ry="8" fill="#000" opacity="0.35" />
      <rect x="-16" y="-20" width="32" height="17" style={tinted("#d98a93")} />
      <rect x="-16" y="-20" width="32" height="17" fill="#000" opacity="0.22" />
      <ellipse cx="0" cy="-20" rx="16" ry="8" style={tinted("#d98a93")} />
      <ellipse cx="0" cy="-20" rx="12.5" ry="6" fill="none" stroke="#000" opacity="0.14" strokeWidth="1" strokeDasharray="2.5 2.5" />
      <ellipse cx="-3" cy="-22" rx="7" ry="3" fill="#fff" opacity="0.14" />
    </g>
  );
}

// A desk is a TOP on supports, not a solid block — the gap under it is what
// separates it from a counter at this size. Side panels rather than four legs:
// four 3px legs turn to mush, a panel reads at any zoom.
export function Desk({ back = false, showLaptop = true }) {
  const W = 2.2;
  const D = 1.2;
  const TOP = 26;
  return (
    <g>
      <TintedBox gx={0.05} gy={0.12} dx={0.16} dy={D - 0.24} h={TOP} fallback="#8f5d49" dark={0.36} mid={0.2} />
      {/* drawer stack under the right end, set back from the top's edge */}
      <TintedBox gx={1.38} gy={0.16} dx={0.7} dy={D - 0.32} h={TOP - 3} fallback="#a87f5f" dark={0.34} mid={0.2} />
      {!back && <g transform={`translate(${project(1.38, D - 0.16).x}, ${project(1.38, D - 0.16).y}) skewY(${SKEW})`}>
        {[-19, -12, -5].map((y) => (
          <g key={y}>
            <rect x="2" y={y - 4} width="12.8" height="6" rx="1.2" fill="#000" opacity="0.13" />
            <rect x="6" y={y - 1.6} width="5" height="1.4" rx="0.7" fill="#fff" opacity="0.2" />
          </g>
        ))}
      </g>}
      <g transform={`translate(0,${-TOP})`}>
        <TintedBox gx={0} gy={0} dx={W} dy={D} h={4} fallback="#b58c6a" dark={0.3} mid={0.16} />
        <g transform="translate(0,-4)">
          {/* a bare slab reads as flat-pack — same seams the tables get */}
          <Planks w={W} d={D} n={3} />
          {/* A separately placed computer or laptop equips this worktop in
              the scene. Keep the classic laptop only on an unequipped desk. */}
          {showLaptop && <g data-desk-part="integrated-laptop"><Laptop back={back} /></g>}
        </g>
      </g>
    </g>
  );
}

// Screen toward the chair (+gy), which is the face isoBox calls `left`.
export function Laptop({ back = false }) {
  // Drawn around gx 0..0.7 so it works both as a placeable item and as the
  // thing sitting on the Desk sprite.
  const X = 0.06;
  const BASE_H = LAPTOP_KEYBOARD.h;
  const lid = isoBox(X + 0.02, back ? 0.5 : 0.17, 0.56, 0.045, 16);
  const keyRow = (gy, n, w) =>
    Array.from({ length: n }, (_, i) => (
      <polygon
        key={`${gy}-${i}`}
        points={floorPatch(LAPTOP_KEYBOARD.gx + i * w, gy, w * 0.72, 0.032)}
        fill="#000"
        opacity="0.28"
      />
    ));
  return (
    <g>
      {/* wedge base */}
      <TintedBox gx={X} gy={0.2} dx={0.6} dy={0.34} h={BASE_H} fallback="#3a3142" tint={false} dark={0.3} mid={0.16} />
      <g transform={`translate(0,${-BASE_H})`}>
        {/* Keys and a trackpad. Without them the base is a slab and the whole
            thing reads as a folded card. */}
        {[0, 0.05, 0.1].map((offset) => keyRow(LAPTOP_KEYBOARD.gy + offset, 8, LAPTOP_KEYBOARD.dx / 8))}
        <polygon points={floorPatch(X + 0.2, 0.42, 0.2, 0.07)} fill="#000" opacity="0.2" />
        <polygon points={floorPatch(X + 0.2, 0.42, 0.2, 0.07)} fill="none" stroke="#fff" strokeWidth="0.4" opacity="0.12" />
      </g>
      {/* lid: bezel first, then the panel inset into it */}
      <polygon points={lid.left} fill="#2b2350" />
      <polygon points={lid.right} fill="#241d33" />
      <polygon points={lid.top} fill="#3a3142" />
      {back ? (
        <g transform={`translate(${project(X + 0.05, 0.545).x}, ${project(X + 0.05, 0.545).y}) skewY(${SKEW})`}>
          <rect x="1" y="-13" width="10" height="10" rx="1" fill="#59566c" />
          <circle cx="6" cy="-8" r="1.2" fill="#d7d4df" opacity="0.65" />
        </g>
      ) : <g transform={`translate(${project(X + 0.05, 0.215).x}, ${project(X + 0.05, 0.215).y}) skewY(${SKEW})`}>
        <rect x="0" y="-14" width="11.5" height="12" rx="0.6" fill="url(#isoScreen)" />
        <rect className="animate-flicker" x="0" y="-14" width="11.5" height="12" rx="0.6" fill="#9db4e8" opacity="0.32" />
        <rect x="1.2" y="-12.4" width="5" height="3.4" rx="0.5" fill="#f7e9e2" opacity="0.42" />
        <rect x="1.2" y="-8" width="7.5" height="0.9" rx="0.45" fill="#f7e9e2" opacity="0.3" />
        <rect x="1.2" y="-6" width="5.5" height="0.9" rx="0.45" fill="#f7e9e2" opacity="0.22" />
      </g>}
    </g>
  );
}

export function CoffeeTable() {
  const W = 1.4;
  const D = 0.9;
  const H = 15;
  return (
    <g>
      {[
        [0.08, 0.08],
        [W - 0.2, 0.08],
        [0.08, D - 0.2],
        [W - 0.2, D - 0.2],
      ].map(([gx, gy]) => (
        <TintedBox
          key={`${gx}-${gy}`}
          gx={gx}
          gy={gy}
          dx={0.12}
          dy={0.12}
          h={H}
          fallback="#8f5d49"
          dark={0.4}
          mid={0.24}
        />
      ))}
      {/* Lower shelf — the thing that makes a coffee table a coffee table. */}
      <g transform={`translate(0,${-5})`}>
        <TintedBox gx={0.14} gy={0.14} dx={W - 0.28} dy={D - 0.28} h={2.5} fallback="#8f5d49" dark={0.48} mid={0.32} />
      </g>
      <g transform={`translate(0,${-H})`}>
        <TintedBox gx={0} gy={0} dx={W} dy={D} h={4} fallback="#a87f5f" dark={0.3} mid={0.16} />
        <g transform="translate(0,-4)">
          <Planks w={W} d={D} n={2} />
        </g>
      </g>
    </g>
  );
}

// Round, so it's built from ellipses rather than boxes (same cylinder recipe
// as the stool): foot disc, pedestal, then the top as a side band with the
// surface sitting on it.
// Cabinet with a set on top. The screen is the whole point, so it gets the
// same lit treatment as the laptop and the cottage monitor — a glowing face,
// not a grey rectangle.
/**
 * The lit face of a screen, drawn inside an already-positioned `skewY(SKEW)`
 * group: the glass inset into its bezel, a flicker pass, and a suggestion of
 * a picture. Shared so the television, the TV unit's set and the monitor all
 * read as the same technology — the set on the unit was noticeably plainer
 * than the standalone TV once that existed.
 */
function ScreenFace({ w, h, picture = true }) {
  return (
    <g>
      <rect x="1.6" y={-h + 2.2} width={w - 3.2} height={h - 4.6} rx="0.8" fill="url(#isoScreen)" />
      <rect
        className="animate-flicker"
        x="1.6"
        y={-h + 2.2}
        width={w - 3.2}
        height={h - 4.6}
        rx="0.8"
        fill="#9db4e8"
        opacity="0.28"
      />
      {picture && (
        <>
          {/* horizon and a warm sun: enough to read as "something is on" */}
          <rect x="1.6" y={-h / 2 - 0.8} width={w - 3.2} height={h / 2 - 3.4} fill="#2b2350" opacity="0.45" />
          <circle cx={w * 0.32} cy={-h + h * 0.34} r={Math.max(1.6, h * 0.09)} fill="#ffe9b0" opacity="0.5" />
        </>
      )}
      <rect x="1.6" y={-h + 2.2} width={w - 3.2} height="1.3" fill="#fff" opacity="0.1" />
    </g>
  );
}

export function Tv() {
  // A flat set on a pedestal: a wide thin panel with a real bezel, the screen
  // inset into it, and a foot that reads from the front. Meant to stand on a
  // cabinet or a sideboard — it `stacks`.
  const W = 1.3;
  const PANEL_H = 30;
  const NECK = 7;
  const panel = isoBox(0.06, 0.16, W - 0.12, 0.05, PANEL_H);
  const faceW = (W - 0.12) * (TILE_W / 2);
  return (
    <g>
      <g transform={`translate(${project(W / 2, 0.24).x}, ${project(W / 2, 0.24).y})`}>
        <ellipse cx="0" cy="-0.5" rx="13" ry="5.2" fill="#171220" />
        <ellipse cx="0" cy="-2" rx="13" ry="5.2" fill="#3a3142" />
      </g>
      <TintedBox gx={W / 2 - 0.07} gy={0.2} dx={0.14} dy={0.08} h={NECK} fallback="#3a3142" tint={false} dark={0.3} mid={0.16} />
      <g transform={`translate(0,${-NECK})`}>
        <polygon points={panel.left} fill="#241d33" />
        <polygon points={panel.right} fill="#171220" />
        <polygon points={panel.top} fill="#4a4152" />
        <g transform={`translate(${project(0.06, 0.21).x}, ${project(0.06, 0.21).y}) skewY(${SKEW})`}>
          <ScreenFace w={faceW} h={PANEL_H} />
          <circle cx={faceW / 2} cy="-1.3" r="0.7" fill="#e8b04b" opacity="0.8" />
        </g>
      </g>
    </g>
  );
}

export function TvUnit() {
  const W = 2;
  const D = 0.6;
  const CAB = 20;
  const SET = 24;
  const setX = 0.5;
  const setW = 1;
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={CAB} fallback="#8f5d49" dark={0.36} mid={0.2} />
      {/* two cupboard doors on the front face */}
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        {[3, 25].map((x) => (
          <g key={x}>
            <rect x={x} y={-CAB + 3} width="20" height={CAB - 6} rx="1.5" fill="#000" opacity="0.14" />
            <circle cx={x + 17} cy={-CAB / 2} r="1.1" fill="#fff" opacity="0.3" />
          </g>
        ))}
      </g>
      <g transform={`translate(0,${-CAB})`}>
        <TintedBox gx={setX} gy={0.12} dx={setW} dy={0.36} h={SET} fallback="#3a3142" tint={false} dark={0.32} mid={0.18} />
        <g
          transform={`translate(${project(setX, 0.48).x}, ${project(setX, 0.48).y}) skewY(${SKEW})`}
        >
          <ScreenFace w={setW * (TILE_W / 2)} h={SET} />
          {/* little feet + a knob, so it reads as a set and not a monolith */}
          <rect x="3" y="-3" width="3" height="3" fill="#241d33" />
          <rect x="18" y="-3" width="3" height="3" fill="#241d33" />
        </g>
      </g>
    </g>
  );
}

// ---- more of what the room already had ---------------------------------- //

/**
 * Plank seams across a tabletop. A bare slab reads as flat-pack; two or three
 * seams running the length of the top are what say "boards". Drawn in the
 * floor plane and lifted by the caller, so the perspective is free.
 */
export function Planks({ w, d, n = 3, opacity = 0.13 }) {
  return Array.from({ length: n }, (_, i) => (
    <polygon
      key={i}
      points={floorPatch(0.06, (d * (i + 1)) / (n + 1), w - 0.12, 0.02)}
      fill="#000"
      opacity={opacity}
    />
  ));
}

export function DiningTable() {
  const W = 1.8;
  const D = 1.1;
  const H = 22;
  return (
    <g>
      {[
        [0.12, 0.12],
        [W - 0.26, 0.12],
        [0.12, D - 0.26],
        [W - 0.26, D - 0.26],
      ].map(([gx, gy]) => (
        <TintedBox key={`${gx}-${gy}`} gx={gx} gy={gy} dx={0.14} dy={0.14} h={H} fallback="#8f5d49" dark={0.42} mid={0.26} />
      ))}
      {/* Apron rail. Four legs under a floating slab is the flat-pack look —
          the rail is what ties them into a piece of furniture. */}
      <g transform={`translate(0,${-(H - 7)})`}>
        <TintedBox gx={0.1} gy={0.1} dx={W - 0.2} dy={D - 0.2} h={4.5} fallback="#8f5d49" dark={0.46} mid={0.3} />
      </g>
      <g transform={`translate(0,${-H})`}>
        <TintedBox gx={0} gy={0} dx={W} dy={D} h={4.5} fallback="#a87f5f" dark={0.3} mid={0.16} />
        <g transform="translate(0,-4.5)">
          <Planks w={W} d={D} />
        </g>
      </g>
    </g>
  );
}

export function WoodStool() {
  const c = project(0.35, 0.35);
  const H = 19;
  return (
    <g>
      {[
        [0.1, 0.1],
        [0.5, 0.1],
        [0.1, 0.5],
        [0.5, 0.5],
      ].map(([gx, gy]) => (
        <TintedBox key={`${gx}-${gy}`} gx={gx} gy={gy} dx={0.1} dy={0.1} h={H} fallback="#8f5d49" dark={0.42} mid={0.26} />
      ))}
      <g transform={`translate(${c.x}, ${c.y - H})`}>
        <ellipse cx="0" cy="3" rx="13" ry="6.5" style={tinted("#a87f5f")} />
        <ellipse cx="0" cy="3" rx="13" ry="6.5" fill="#000" opacity="0.3" />
        <ellipse cx="0" cy="0" rx="13" ry="6.5" style={tinted("#b58c6a")} />
        <ellipse cx="-3" cy="-1.5" rx="6" ry="2.6" fill="#fff" opacity="0.08" />
      </g>
    </g>
  );
}

// ---- new decoration ----------------------------------------------------- //

/** Upright piano: case, fallboard, keys on the front-left face, candlesticks. */
export function Piano() {
  const box = isoBox(0, 0, 2, 0.8, 62);
  const face = project(0, 0.8);
  return (
    <g>
      <polygon points={box.left} style={tinted("#4a3a5b")} />
      <polygon points={box.left} fill="#000" opacity="0.16" />
      <polygon points={box.right} style={tinted("#4a3a5b")} />
      <polygon points={box.right} fill="#000" opacity="0.34" />
      <polygon points={box.top} style={tinted("#4a3a5b")} />
      <polygon points={box.top} fill="#fff" opacity="0.07" />
      {/* contact band + top-edge catch — the only large hand-rolled box
          without them, so it floated beside furniture that has weight */}
      {(() => {
        const { B, C, D } = box.corners;
        const up = (p) => `${p.x},${p.y - 62}`;
        return (
          <>
            <polygon points={`${D.x},${D.y} ${C.x},${C.y} ${C.x},${C.y - 7} ${D.x},${D.y - 7}`} fill="#000" opacity="0.15" />
            <polygon points={`${B.x},${B.y} ${C.x},${C.y} ${C.x},${C.y - 7} ${B.x},${B.y - 7}`} fill="#000" opacity="0.15" />
            <polyline points={`${up(D)} ${up(C)} ${up(B)}`} fill="none" stroke="#fff" opacity="0.13" strokeWidth="1.3" strokeLinejoin="round" />
          </>
        );
      })()}
      {/* everything below lives on the front-left face */}
      <g transform={`translate(${face.x}, ${face.y}) skewY(${SKEW})`}>
        <rect x="3" y="-56" width="42" height="20" rx="1.5" fill="#000" opacity="0.18" />
        {/* fallboard, then the keybed jutting out over it */}
        <rect x="2" y="-34" width="44" height="5" rx="1.5" fill="#2f2540" />
        <rect x="1" y="-29" width="46" height="7" rx="1" fill="#f7e9e2" />
        {Array.from({ length: 15 }, (_, i) => (
          <rect key={i} x={2.5 + i * 3} y="-29" width="0.7" height="7" fill="#2b2350" opacity="0.55" />
        ))}
        {[0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((i) => (
          <rect key={`b${i}`} x={4.1 + i * 3} y="-29" width="1.8" height="4.2" fill="#2b2350" />
        ))}
        <rect x="1" y="-22" width="46" height="3" rx="1" fill="#000" opacity="0.25" />
        {/* pedals */}
        <rect x="20" y="-6" width="3" height="4" fill="#e8b04b" opacity="0.7" />
        <rect x="25" y="-6" width="3" height="4" fill="#e8b04b" opacity="0.7" />
      </g>
    </g>
  );
}

/** Artist's easel: two front legs and a rear strut, canvas on the ledge. */
export function Easel() {
  const c = project(0.45, 0.4);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <g stroke="var(--tint, #a87f5f)" strokeWidth="3.4" strokeLinecap="round" fill="none">
        <path d="M-11 0 L-2 -54" />
        <path d="M11 2 L2 -54" />
        <path d="M4 -2 L1 -50" opacity="0.55" />
      </g>
      {/* canvas, tilted back a touch, with a half-finished sky on it */}
      <g transform="translate(0,-34) rotate(-3)">
        <rect x="-17" y="-20" width="34" height="28" rx="1" fill="#f7e9e2" />
        <rect x="-17" y="-20" width="34" height="28" rx="1" fill="none" stroke="#000" opacity="0.16" strokeWidth="1.2" />
        <rect x="-15" y="-18" width="30" height="13" fill="#8ec9ea" opacity="0.55" />
        <ellipse cx="7" cy="-14" rx="4" ry="4" fill="#ffe9b0" opacity="0.8" />
        <path d="M-15 -5 q8 -6 15 0 q7 -5 15 0 l0 11 l-30 0 z" fill="#7faf8f" opacity="0.6" />
      </g>
      {/* ledge + a palette hooked over its end */}
      <rect x="-19" y="-21" width="38" height="3.6" rx="1.6" style={tinted("#a87f5f")} />
      <rect x="-19" y="-21" width="38" height="3.6" rx="1.6" fill="#000" opacity="0.2" />
      <ellipse cx="17" cy="-15" rx="6" ry="4.2" fill="#c98a4b" />
      {[["#e8a3a8", 14.5], ["#7faf8f", 17], ["#5b6b9b", 19.5]].map(([col, x]) => (
        <circle key={col} cx={x} cy={-15.5} r="1.2" fill={col} />
      ))}
    </g>
  );
}

export function RecordPlayer() {
  const c = project(0.55, 0.32);
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={1.2} dy={0.7} h={22} fallback="#6b4a39" />
      {/* the disc spins lazily in the iso plane (rotation inside a squashed
          group) — the label's highlight dot is what makes the spin visible */}
      <g transform={`translate(${c.x}, ${c.y - 22}) scale(1, 0.5)`}>
        <g className="disc-spin">
          <circle cx="0" cy="0" r="15" fill="#241d33" />
          <circle cx="0" cy="0" r="12.5" fill="none" stroke="#3a3142" strokeWidth="0.9" opacity="0.8" />
          <circle cx="0" cy="0" r="9.5" fill="none" stroke="#3a3142" strokeWidth="0.9" opacity="0.8" />
          <circle cx="0" cy="0" r="4.6" fill="#d98a93" />
          <circle cx="3.1" cy="-1.2" r="1" fill="#f7e9e2" opacity="0.85" />
        </g>
      </g>
      {/* tonearm resting over the edge of the disc */}
      <circle cx={c.x + 17} cy={c.y - 26} r="2.4" fill="#3a3142" />
      <line x1={c.x + 17} y1={c.y - 26} x2={c.x + 5} y2={c.y - 24} stroke="#3a3142" strokeWidth="1.7" strokeLinecap="round" />
    </g>
  );
}

// ---- things that sit ON surfaces --------------------------------------- //
// All `stacks: true` in the catalog, so dropping one on a desk or table lifts
// it onto the top instead of leaving it on the floor.

/** An actual computer: monitor on a stand, keyboard in front, tower beside
 *  it. The lit screen is the point — a dark rectangle reads as a box. */
export function Computer() {
  const screen = isoBox(0.1, 0.32, 0.9, 0.055, 24);
  const panelW = 0.9 * (TILE_W / 2);
  return (
    <g>
      {/* Monitor first: it is the FURTHEST back thing here. The tower used to
          be drawn before it and sat at a nearer front corner, so the panel
          painted over the machine it belongs to. */}
      <g transform={`translate(${project(0.56, 0.46).x}, ${project(0.56, 0.46).y})`}>
        <ellipse cx="0" cy="0" rx="11" ry="5" fill="#241d33" />
        <ellipse cx="0" cy="-1.6" rx="11" ry="5" fill="#4a4152" />
      </g>
      <TintedBox gx={0.51} gy={0.42} dx={0.1} dy={0.08} h={9} fallback="#3a3142" tint={false} dark={0.3} mid={0.16} />
      <g transform="translate(0,-9)">
        <polygon points={screen.left} fill="#241d33" />
        <polygon points={screen.right} fill="#171220" />
        <polygon points={screen.top} fill="#4a4152" />
        <g transform={`translate(${project(0.1, 0.375).x}, ${project(0.1, 0.375).y}) skewY(${SKEW})`}>
          <ScreenFace w={panelW} h={24} picture={false} />
          {/* a window with a title bar, then a couple of text lines */}
          <rect x="3" y="-20" width="10" height="7.5" rx="0.8" fill="#f7e9e2" opacity="0.5" />
          <rect x="3" y="-20" width="10" height="1.8" rx="0.8" fill="#f7e9e2" opacity="0.7" />
          <rect x="3" y="-10.5" width="12" height="1.1" rx="0.55" fill="#f7e9e2" opacity="0.38" />
          <rect x="3" y="-8.1" width="8" height="1.1" rx="0.55" fill="#f7e9e2" opacity="0.26" />
          <rect x="3" y="-5.7" width="14" height="1.1" rx="0.55" fill="#f7e9e2" opacity="0.2" />
        </g>
      </g>
      {/* Tower: a vent grille, a slot and a power light are the difference
          between a PC and a black box. */}
      <TintedBox gx={1.05} gy={0.12} dx={0.3} dy={0.5} h={24} fallback="#3a3142" tint={false} dark={0.32} mid={0.18} />
      <g transform={`translate(${project(1.05, 0.62).x}, ${project(1.05, 0.62).y}) skewY(${SKEW})`}>
        <rect x="1.5" y="-21" width="4.5" height="1.4" rx="0.5" fill="#000" opacity="0.35" />
        {[-17, -15.4, -13.8, -12.2].map((y) => (
          <rect key={y} x="1.5" y={y} width="4.5" height="0.8" fill="#000" opacity="0.28" />
        ))}
        <circle cx="3.7" cy="-4" r="0.9" fill="#7faf8f" />
      </g>
      {/* Keyboard with key rows, and a mouse beside it — both nearer still. */}
      <TintedBox {...COMPUTER_KEYBOARD} fallback="#4a4152" tint={false} dark={0.28} mid={0.14} />
      <g transform={`translate(0,${-COMPUTER_KEYBOARD.h})`}>
        {[0.03, 0.085, 0.14].map((offset) =>
          Array.from({ length: 9 }, (_, i) => (
            <polygon
              key={`${offset}-${i}`}
              points={floorPatch(COMPUTER_KEYBOARD.gx + 0.04 + i * 0.072, COMPUTER_KEYBOARD.gy + offset, 0.05, 0.03)}
              fill="#000"
              opacity="0.26"
            />
          ))
        )}
      </g>
      <g transform={`translate(${project(1.02, 0.8).x}, ${project(1.02, 0.8).y})`}>
        <ellipse cx="0" cy="-2" rx="4.2" ry="2.6" fill="#241d33" />
        <ellipse cx="0" cy="-3.2" rx="4.2" ry="2.6" fill="#5b5166" />
        <rect x="-0.4" y="-5.6" width="0.8" height="2" rx="0.4" fill="#000" opacity="0.3" />
      </g>
    </g>
  );
}
