import { useEffect, useState } from 'react';
import { SKEW, project, floorPatch } from '../lib/iso';
import { tinted } from '../lib/tint';
import { TintedBox } from './IsoItemPrimitives';
import { ShelfBooks, ShelfVine } from './IsoStorageItems';

// ---- structure ---------------------------------------------------------- //

export function Stairs({ back }) {
  // A solid stepped mass: every tread is a box running from the FLOOR up to
  // its own height, not a slab floating at that height. Built as floating
  // slabs you see daylight under the flight; built solid, each nearer step
  // overlaps the base of the one behind and the whole thing reads as one
  // piece of joinery.
  //
  // It climbs AWAY from the camera. The first version ascended toward the
  // viewer, which put the top of the flight — and the dark landing it
  // disappears into — hanging in the middle of the room.
  //
  // Where it goes at the top is deliberately not modelled: a real upper floor
  // would mean giving every placement a level, and the depth sort and the drag
  // engine would both have to learn about height.
  // Six steps, not eight: at a full storey the flight was as tall as the wall
  // and swallowed whatever stood behind it. This reads as stairs up to a
  // mezzanine and lets the room breathe.
  const STEPS = 6;
  const W = 1;
  const D = 2.5;
  const RISE = 11;
  const run = D / STEPS;
  const treads = Array.from({ length: STEPS }, (_, i) => {
    // i = 0 is the far, tall end. Reversed for the away-facing rotations.
    const level = back ? i + 1 : STEPS - i;
    return (
      <g key={i}>
        <TintedBox
          gx={0}
          gy={i * run}
          dx={W}
          dy={run + 0.02}
          h={level * RISE}
          fallback="#a87f5f"
          dark={0.34}
          mid={0.18}
        />
      </g>
    );
  });
  return (
    <g>
      {/* The shadow the flight casts back onto itself at the head, so the top
          tread doesn't read as the top of a plain block. */}
      <g transform={`translate(0,${-(back ? 1 : STEPS) * RISE})`}>
        <polygon points={floorPatch(0, 0, W, 0.08)} fill="#000" opacity="0.22" />
      </g>
      {treads}
    </g>
  );
}

export function Railing() {
  // Posts, a handrail, and thin balusters tied into a planted sole rail. The
  // sole matters at room scale: verticals that simply stop at the floor read
  // as loose sticks hovering in front of it.
  const W = 2;
  const H = 32;
  return (
    <g data-contact-structure="railing">
      {[0.04, W / 2 - 0.07, W - 0.18].map((gx) => (
        <TintedBox key={gx} gx={gx} gy={0.05} dx={0.14} dy={0.14} h={H} fallback="#6b4436" dark={0.36} mid={0.2} />
      ))}
      {Array.from({ length: 9 }, (_, i) => {
        const gx = 0.18 + (i * (W - 0.42)) / 8;
        return (
          <TintedBox
            key={gx}
            gx={gx}
            gy={0.09}
            dx={0.05}
            dy={0.05}
            h={H - 4}
            fallback="#8f5d49"
            dark={0.38}
            mid={0.22}
          />
        );
      })}
      <g data-contact-part="lower-rail">
        <TintedBox
          gx={0.02}
          gy={0.055}
          dx={W - 0.04}
          dy={0.13}
          h={4}
          fallback="#8f5d49"
          dark={0.38}
          mid={0.22}
        />
      </g>
      <g transform={`translate(0,${-H})`}>
        <g data-contact-part="handrail">
          <TintedBox
            gx={0}
            gy={0.02}
            dx={W}
            dy={0.2}
            h={5}
            fallback="#a87f5f"
            dark={0.28}
            mid={0.14}
          />
        </g>
      </g>
    </g>
  );
}

export function Pillar() {
  // Base, shaft, capital. The two flares are the whole difference between a
  // column and a fencepost.
  const H = 92;
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={0.6} dy={0.6} h={9} fallback="#cbb6a0" dark={0.32} mid={0.18} />
      <g transform="translate(0,-9)">
        <TintedBox gx={0.1} gy={0.1} dx={0.4} dy={0.4} h={H} fallback="#e0cdb8" dark={0.3} mid={0.15} />
        <g transform={`translate(0,${-H})`}>
          <TintedBox gx={0} gy={0} dx={0.6} dy={0.6} h={10} fallback="#cbb6a0" dark={0.32} mid={0.18} />
        </g>
      </g>
    </g>
  );
}

// ---- wall decor — drawn for the RIGHT wall (the plane along +gx at gy=0)
// inside a skewY group; the scene mirrors the whole sprite for the left wall.

export function Frame() {
  return (
    <g transform={`skewY(${SKEW})`}>
      <rect x="1" y="-98" width="32" height="42" rx="2" style={tinted("#8a5346")} />
      <rect x="1" y="-98" width="32" height="42" rx="2" fill="#000" opacity="0.15" />
      <rect x="4.5" y="-94.5" width="25" height="35" fill="url(#isoSky)" />
      <circle cx="22" cy="-87" r="4" fill="#f7e9e2" opacity="0.9" />
      <path d="M4.5 -66 q6 -9 12 -3 q7 -8 12.5 -1 l0 10.5 l-24.5 0 z" fill="#2b2350" />
    </g>
  );
}

export function WallShelf() {
  return (
    <g transform={`skewY(${SKEW})`}>
      <rect x="0" y="-78" width="38" height="5" rx="1.5" style={tinted("#a87f5f")} />
      <rect x="0" y="-78" width="38" height="5" rx="1.5" fill="#000" opacity="0.12" />
      <polygon points="4,-73 10,-73 4,-66" fill="#6b4a39" />
      <polygon points="30,-73 36,-73 30,-66" fill="#6b4a39" />
      <ShelfBooks x={3} base={-78} />
      <ShelfVine x={25} base={-78} />
    </g>
  );
}

export function Mirror() {
  return (
    <g transform={`skewY(${SKEW})`}>
      <circle cx="11" cy="-80" r="13" style={tinted("#e8b04b")} />
      <circle cx="11" cy="-80" r="10" fill="#cbe8ef" opacity="0.85" />
      <path d="M6 -86 q4 -3 8 -1" stroke="#fff" strokeWidth="1.6" fill="none" opacity="0.7" />
    </g>
  );
}

// ---- architecture ------------------------------------------------------ //
// Openings, not decoration. A room made only of flat walls reads as a box;
// the reference art always has an arch or a door giving the eye somewhere
// else to go. These are drawn as RECESSES rather than holes punched through
// the wall geometry: a real hole would show the sky behind an interior wall,
// which is wrong, whereas a dark reveal with a sliver of floor beyond reads
// as another room and costs one sprite.

/** The shape of an opening with a rounded top, in wall space. */
function archPath(x, w, h) {
  const r = w / 2;
  return `M${x} 0 L${x} ${-(h - r)} A ${r} ${r} 0 0 1 ${x + w} ${-(h - r)} L${x + w} 0 Z`;
}

export function Archway() {
  const W = 48;
  const H = 96;
  const r = W / 2;
  return (
    <g transform={`skewY(${SKEW})`}>
      {/* Outer moulding, then a second ring stepped in from it. Two rings
          rather than one is what gives the opening a REVEAL — a single ring
          reads as a shape cut out of the wall with scissors. */}
      <path d={archPath(0, W, H)} style={tinted("#a87f5f")} />
      <path d={archPath(0, W, H)} fill="#000" opacity="0.14" />
      <path d={archPath(3, W - 6, H - 4)} style={tinted("#a87f5f")} />
      <path d={archPath(3, W - 6, H - 4)} fill="#000" opacity="0.3" />
      {/* the jamb the light falls on, offset so one side stays bright */}
      <path d={archPath(6, W - 12, H - 8)} fill="#fff" opacity="0.07" />
      <path d={archPath(8, W - 15, H - 10)} fill="#100a17" opacity="0.93" />
      {/* Space beyond: a far wall catching a little light, then a lit floor
          strip at its foot. Nothing is punched through the wall geometry — a
          real hole would show the SKY behind an interior wall. */}
      <rect x={10} y={-46} width={W - 20} height={46} fill="#ffe9b0" opacity="0.11" />
      <rect x={10} y={-15} width={W - 20} height={15} fill="#ffe9b0" opacity="0.19" />
      <rect x={W / 2 - 5} y={-H + 16} width={10} height={H - 30} fill="#fff" opacity="0.045" />
      {/* keystone at the crown */}
      <path d={`M${W / 2 - 5} ${-(H - r) - r + 1} l10 0 l2 9 l-14 0 Z`} style={tinted("#cbb6a0")} />
      <path d={`M${W / 2 - 5} ${-(H - r) - r + 1} l10 0 l2 9 l-14 0 Z`} fill="#000" opacity="0.1" />
      {/* threshold: the strip of floor you'd step over */}
      <rect x="4" y="-3" width={W - 8} height="3" style={tinted("#cbb6a0")} />
      <rect x="4" y="-3" width={W - 8} height="3" fill="#000" opacity="0.18" />
    </g>
  );
}

export function Doorway() {
  const W = 29;
  const H = 88;
  return (
    <g transform={`skewY(${SKEW})`}>
      {/* architrave: a moulding standing PROUD of the wall, which is what a
          door surround actually is */}
      <rect x="-3" y={-H - 3} width={W + 6} height={H + 3} rx="1" style={tinted("#8f5d49")} />
      <rect x="-3" y={-H - 3} width={W + 6} height={H + 3} rx="1" fill="#000" opacity="0.26" />
      <rect x="-1" y={-H - 1} width={W + 2} height={H + 1} style={tinted("#8f5d49")} />
      <rect x="-1" y={-H - 1} width={W + 2} height={H + 1} fill="#fff" opacity="0.06" />
      {/* the leaf, set back into its frame */}
      <rect x="2.5" y={-H + 3} width={W - 5} height={H - 3} style={tinted("#a87f5f")} />
      {/* Sunk panels get a light top edge and a dark bottom one — a flat dark
          rectangle reads as a sticker, the two edges make it a recess. */}
      {[[-H + 9, 30], [-H + 45, 32]].map(([y, h]) => (
        <g key={y}>
          <rect x="6" y={y} width={W - 12} height={h} rx="0.5" fill="#000" opacity="0.17" />
          <rect x="6" y={y} width={W - 12} height="1.2" fill="#000" opacity="0.16" />
          <rect x="6" y={y + h - 1.2} width={W - 12} height="1.2" fill="#fff" opacity="0.1" />
        </g>
      ))}
      {/* hinges, handle on a backplate, and a threshold under it all */}
      {[-H + 14, -22].map((y) => (
        <rect key={y} x="1.5" y={y} width="2" height="7" rx="0.6" fill="#c9a227" opacity="0.75" />
      ))}
      <rect x={W - 10} y="-45" width="5" height="11" rx="1.5" fill="#c9a227" opacity="0.6" />
      <circle cx={W - 7.5} cy="-40" r="2.1" fill="#e8b04b" />
      <rect x="-3" y="-3" width={W + 6} height="3" fill="#000" opacity="0.22" />
    </g>
  );
}

export function BigWindow() {
  const W = 43;
  const H = 78;
  const top = -H - 12;
  return (
    <g transform={`skewY(${SKEW})`}>
      {/* Outer casing, then the reveal stepped in from it — the same two-ring
          trick the archway uses, so the glass sits INSIDE the wall rather than
          on it. */}
      <rect x="-2.5" y={top - 2.5} width={W + 5} height={H + 5} rx="1" style={tinted("#46396f")} />
      <rect x="-2.5" y={top - 2.5} width={W + 5} height={H + 5} rx="1" fill="#000" opacity="0.28" />
      <rect x="0" y={top} width={W} height={H} rx="1" style={tinted("#46396f")} />
      <rect x="0" y={top} width={W} height={H} rx="1" fill="#fff" opacity="0.07" />
      <rect x="3" y={top + 3} width={W - 6} height={H - 6} fill="url(#isoSky)" />
      {/* glazing bars: two lights over two, like the built-in window, each bar
          with its own shadow so the glass reads as set back */}
      <rect x={W / 2 - 1.5} y={top + 3} width="3" height={H - 6} style={tinted("#46396f")} />
      <rect x="3" y={top + H / 2 - 1.5} width={W - 6} height="3" style={tinted("#46396f")} />
      <rect x={W / 2 + 1.5} y={top + 3} width="1.2" height={H - 6} fill="#000" opacity="0.18" />
      <rect x="3" y={top + H / 2 + 1.5} width={W - 6} height="1.2" fill="#000" opacity="0.18" />
      {/* a transom bar near the head, then the sill with its return */}
      <rect x="3" y={top + 14} width={W - 6} height="2.4" style={tinted("#46396f")} />
      <rect x="-4" y={top + H} width={W + 8} height="4" rx="1" style={tinted("#cbb6a0")} />
      <rect x="-4" y={top + H} width={W + 8} height="4" rx="1" fill="#000" opacity="0.12" />
      <rect x="-2.5" y={top + H + 4} width={W + 5} height="3" fill="#000" opacity="0.24" />
      {/* the light it throws down the wall below the sill */}
      <rect x="2" y={top + H + 7} width={W - 4} height="18" fill="#ffe9b0" opacity="0.06" />
    </g>
  );
}

/**
 * The wall clock tells the REAL time.
 *
 * It owns its own 30-second interval rather than being driven from above:
 * IsoRoom is memo'd precisely so the scene doesn't re-render on a timer, and
 * a component's own state updates re-render only itself, so this costs one
 * tiny subtree a minute and only when a clock is actually placed.
 *
 * The hands rotate about (0,0) inside a translated group — no CSS
 * transform-origin, which on SVG would fight the `transform` attribute the
 * parent already carries (see the note in index.css about that class of bug).
 */
export function WallClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const minutes = now.getMinutes() + now.getSeconds() / 60;
  const minuteAngle = minutes * 6;
  const hourAngle = ((now.getHours() % 12) + minutes / 60) * 30;
  return (
    <g transform={`skewY(${SKEW})`}>
      <circle cx="10" cy="-86" r="11" style={tinted("#8a5346")} />
      <circle cx="10" cy="-86" r="11" fill="#000" opacity="0.12" />
      <circle cx="10" cy="-86" r="8.6" fill="#f7e9e2" />
      {[
        [10, -93.4],
        [17.4, -86],
        [10, -78.6],
        [2.6, -86],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.7" fill="#3a3142" />
      ))}
      <g transform="translate(10,-86)">
        <g className="clock-tick" transform={`rotate(${hourAngle})`}>
          <line x1="0" y1="0" x2="0" y2="-5" stroke="#3a3142" strokeWidth="1.7" strokeLinecap="round" />
        </g>
        <g className="clock-tick" transform={`rotate(${minuteAngle})`}>
          <line x1="0" y1="0" x2="0" y2="-7.6" stroke="#3a3142" strokeWidth="1.2" strokeLinecap="round" />
        </g>
        <circle cx="0" cy="0" r="1.1" fill="#3a3142" />
      </g>
    </g>
  );
}

// ---- new wall decor ----------------------------------------------------- //
// Same rule as the frame and the clock: drawn inside a skewY(SKEW) group for
// the RIGHT wall, and the scene mirrors it onto the left one.

export function Poster() {
  return (
    <g transform={`skewY(${SKEW})`}>
      <rect x="2" y="-92" width="20" height="27" style={tinted("#5b6b9b")} />
      <rect x="2" y="-92" width="20" height="27" fill="#000" opacity="0.12" />
      <circle cx="12" cy="-83" r="4.5" fill="#e8b04b" />
      <path d="M2 -71 q5 -8 10 -3 q5 -6 10 1 l0 6 l-20 0 z" fill="#3f7f63" />
      <rect x="2" y="-92" width="20" height="27" fill="none" stroke="#f7e9e2" strokeWidth="0.8" opacity="0.22" />
    </g>
  );
}

export function Curtain() {
  const drapes = [
    {
      side: "left",
      body: "M1 -101 C3 -99 4.8 -103 6.8 -101 C8.8 -99 10.8 -103 13 -101 C15 -92 12.5 -82 8.5 -77 C7.2 -72 10.5 -63 14 -55 C9.5 -52.5 4.5 -53.5 0 -55 C2.3 -68 1 -84 1 -101 Z",
      shade: "M2.2 -100 C4.3 -98 5.1 -102 6.6 -100 C7.2 -91 6.5 -82 5.2 -76 C4.6 -68 5.3 -60 6.3 -54 C3.8 -53.8 1.8 -54.3 0 -55 C2.3 -68 1 -84 1 -101 Z",
      light: "M9.1 -100 C10.8 -101.5 12 -101.5 13 -101 C14 -91 11.8 -82 8.5 -77 C8.3 -72 11.5 -62 13.2 -56 C11.8 -55.2 10.5 -54.8 9.2 -54.5 C8.2 -64 6.8 -70 7.2 -76 C10.2 -84 10.2 -93 9.1 -100 Z",
      tie: "M3.7 -77 Q6.4 -75.4 9.5 -77 L9.2 -73.7 Q6.2 -72.2 3.5 -74 Z",
    },
    {
      side: "right",
      body: "M25.4 -101 C27.6 -99 29.5 -103 31.5 -101 C33.5 -99 35.4 -103 37.5 -101 C37.5 -84 36.2 -68 38.5 -55 C34 -53.5 29 -52.5 24.5 -55 C28 -63 31.3 -72 30 -77 C26 -82 23.5 -92 25.4 -101 Z",
      shade: "M31.8 -100 C33.3 -102 34.2 -98 36.3 -100 C36.3 -84 35 -68 37.3 -55 C35.5 -54.3 33.5 -53.8 31 -54 C32 -60 32.7 -68 32 -76 C30.7 -82 30 -91 31.8 -100 Z",
      light: "M25.4 -101 C26.4 -101.5 27.6 -101.5 29.3 -100 C28.2 -93 28.2 -84 31.2 -76 C31.6 -70 30.2 -64 29.2 -54.5 C27.9 -54.8 26.6 -55.2 25.2 -56 C26.9 -62 30.1 -72 30 -77 C26.7 -82 24.4 -91 25.4 -101 Z",
      tie: "M28.9 -77 Q32 -75.4 34.7 -77 L34.9 -74 Q32.2 -72.2 29.2 -73.7 Z",
    },
  ];

  return (
    <g transform={`skewY(${SKEW})`}>
      {/* A projecting timber rail, rather than a line pasted onto the wall. */}
      <path d="M-1.5 -102.5 H39.9" stroke="#000" strokeWidth="4.4" strokeLinecap="round" opacity="0.18" />
      <rect data-curtain-part="rail" x="-1.5" y="-105" width="41.4" height="3.2" rx="1.6" fill="#76513d" />
      <path d="M0 -104.4 H38.4" stroke="#fff3e0" strokeWidth="0.7" strokeLinecap="round" opacity="0.2" />
      <circle cx="-2" cy="-103.4" r="2.3" fill="#8c674d" />
      <circle cx="40.4" cy="-103.4" r="2.3" fill="#8c674d" />
      {[3.2, 35.2].map((x) => (
        <path key={x} d={`M${x} -102 v4.2 h3`} fill="none" stroke="#5a3d31" strokeWidth="1.5" strokeLinecap="round" />
      ))}

      {/* Rings remain independent of the animated cloth, so the panels feel
          suspended from the rail instead of fused to it. */}
      {[2.6, 6.2, 9.8, 13, 25.4, 28.7, 32.3, 36.2].map((x) => (
        <ellipse key={x} data-curtain-part="ring" cx={x} cy="-101.2" rx="1.1" ry="2.2"
          fill="none" stroke="#b89563" strokeWidth="1.1" />
      ))}

      {drapes.map((drape, index) => (
        <g
          key={drape.side}
          data-curtain-part="drape"
          className="curtain-sway"
          style={{ animationDelay: `calc(var(--phase, 0s) + ${index * 0.38}s)` }}
        >
          <path d={drape.body} style={tinted("#d98a93")} />
          {/* One broad shadow and one lit plane survive room scale better than
              narrow stripes, while the silhouette supplies the lower folds. */}
          <path d={drape.shade} fill="#000" opacity="0.14" />
          <path d={drape.light} fill="#fff3e0" opacity="0.12" />
          <path d={drape.tie} data-curtain-part="tieback" fill="#d0ae78" />
          <path d={drape.tie} fill="none" stroke="#624638" strokeWidth="0.65" opacity="0.45" />
        </g>
      ))}
    </g>
  );
}

export function HangingPlant() {
  return (
    <g transform={`skewY(${SKEW})`} data-contact-structure="hanging-plant">
      <line x1="8" y1="-104" x2="8" y2="-96" stroke="#6b4a39" strokeWidth="1.2" />
      {/* the sway class sits on a group with NO transform attribute of its
          own — a CSS transform on an element that also has one would win
          outright and drop the pot through the wall */}
      <g className="room-sway-hanging">
        <path data-contact-part="hanger" d="M8 -96 L2.5 -87 M8 -96 L13.5 -87" fill="none" stroke="#6b4a39" strokeWidth="1" />
        {/* Leaves sit behind the vessel; their roots disappear below its rim. */}
        <path d="M4 -88 q-4 12 -2 23 q4 -11 3 -23 z" fill="#3f7f63" />
        <path d="M11 -88 q5 10 3 21 q-5 -10 -4 -21 z" fill="#56a07c" />
        <path d="M8 -88 q0 15 1 25 q2 -13 1 -25 z" fill="#3f7f63" />
        <path data-contact-part="pot" d="M2 -88 l12 0 l-2 10 l-8 0 z" style={tinted("#c0563f")} />
        <path d="M8 -88 l6 0 l-2 10 l-4 0 z" fill="#000" opacity="0.18" />
        <ellipse cx="8" cy="-88" rx="6.2" ry="2" fill="#7d4838" />
        <ellipse data-contact-part="soil" cx="8" cy="-88.3" rx="4.7" ry="1.2" fill="#493529" />
        <path data-contact-part="pot-rim" d="M1.5 -88.7 Q8 -85.9 14.5 -88.7" fill="none" stroke="#e0785c" strokeWidth="1.7" />
      </g>
    </g>
  );
}

export function Corkboard() {
  const NOTES = [
    [3, -92, "#e8b04b", 8, 7],
    [13, -93, "#7faf8f", 7, 8],
    [21, -90, "#e8a3a8", 6, 6],
    [4, -80, "#cbe8ef", 7, 6],
    [14, -82, "#9b8bd6", 9, 7],
  ];
  return (
    <g transform={`skewY(${SKEW})`}>
      <rect x="0" y="-96" width="29" height="32" rx="1.5" style={tinted("#c98a4b")} />
      <rect x="0" y="-96" width="29" height="32" rx="1.5" fill="#000" opacity="0.2" />
      <rect x="1.5" y="-94.5" width="26" height="29" fill="#b5844f" />
      {NOTES.map(([x, y, fill, w, h]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={w} height={h} fill={fill} opacity="0.9" />
          <circle cx={x + w / 2} cy={y + 1.2} r="0.8" fill="#d96a6a" />
        </g>
      ))}
    </g>
  );
}

export function Pennant() {
  return (
    <g transform={`skewY(${SKEW})`}>
      <line x1="2" y1="-94" x2="20" y2="-94" stroke="#6b4a39" strokeWidth="1.2" />
      <g className="room-sway-hanging">
        <path d="M3 -93 l16 0 l-8 20 z" style={tinted("#5b6b9b")} />
        <path d="M11 -93 l8 0 l-8 20 z" fill="#000" opacity="0.16" />
        <circle cx="11" cy="-85" r="3.2" fill="#ffe9b0" opacity="0.85" />
      </g>
    </g>
  );
}

/** Folding screen: three hinged panels, so it zig-zags across the tile rather
 *  than standing as one flat wall. */
export function FoldingScreen() {
  const H = 58;
  // Panel corners in GRID space — the zig-zag is real geometry, which is what
  // makes it read as folded from any camera angle.
  const pts = [
    [0, 0.34],
    [0.55, 0.06],
    [1.1, 0.34],
    [1.6, 0.06],
  ];
  return (
    <g>
      {pts.slice(0, -1).map(([gx, gy], i) => {
        const a = project(gx, gy);
        const b = project(pts[i + 1][0], pts[i + 1][1]);
        return (
          <g key={i}>
            <polygon
              points={`${a.x},${a.y - H} ${b.x},${b.y - H} ${b.x},${b.y} ${a.x},${a.y}`}
              style={tinted("#7faf8f")}
            />
            <polygon
              points={`${a.x},${a.y - H} ${b.x},${b.y - H} ${b.x},${b.y} ${a.x},${a.y}`}
              fill="#000"
              opacity={i % 2 ? 0.3 : 0.12}
            />
            {/* paper inset + a branch motif on the lighter panels */}
            <polygon
              points={`${a.x + 3},${a.y - H + 6} ${b.x - 3},${b.y - H + 6} ${b.x - 3},${b.y - 8} ${a.x + 3},${a.y - 8}`}
              fill="#f7e9e2"
              opacity={i % 2 ? 0.12 : 0.22}
            />
            {i % 2 === 0 && (
              <path
                d={`M${a.x + 6} ${a.y - 12} q6 -14 12 -20`}
                fill="none"
                stroke="#2f2540"
                strokeWidth="1.1"
                opacity="0.28"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

export function StandMirror() {
  const c = project(0.3, 0.2);
  const H = 62;
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="0" rx="10" ry="4.5" style={tinted("#8f5d49")} />
      <ellipse cx="0" cy="0" rx="10" ry="4.5" fill="#000" opacity="0.32" />
      <rect x="-11" y={-H} width="22" height={H - 3} rx="10" style={tinted("#8f5d49")} />
      <rect x="-11" y={-H} width="22" height={H - 3} rx="10" fill="#000" opacity="0.15" />
      <rect x="-8.5" y={-H + 3} width="17" height={H - 9} rx="8" fill="url(#isoSky)" opacity="0.9" />
      <path d={`M-6 ${-H + 13} q6 -6 12 -2`} stroke="#fff" strokeWidth="1.6" fill="none" opacity="0.3" />
    </g>
  );
}
