import { SKEW, TILE_W, project, isoBox, floorPatch } from '../lib/iso';
import { tinted } from '../lib/tint';
import { SoftBox, TintedBox } from './IsoItemPrimitives';
import { SteamWisps } from './IsoAmbientEffects';
import { PlantPot } from './IsoPlantItems';

export function Radio() {
  const W = 0.7;
  const D = 0.25;
  const H = 15;
  const face = W * (TILE_W / 2);
  const top = project(0.55, 0.12);
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H} fallback="#8a5346" dark={0.34} mid={0.2} />
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        {/* speaker grille + dial: the two things that say "radio" */}
        <rect x="1.5" y={-H + 2.5} width={face * 0.5} height={H - 5} rx="1" fill="#241d33" opacity="0.5" />
        {[0, 1, 2].map((i) => (
          <line
            key={i}
            x1="2.5"
            y1={-H + 4.5 + i * 3}
            x2={face * 0.5}
            y2={-H + 4.5 + i * 3}
            stroke="#f7e9e2"
            strokeWidth="0.7"
            opacity="0.3"
          />
        ))}
        <circle cx={face * 0.75} cy={-H + 5} r="1.9" fill="#e8b04b" />
        <circle cx={face * 0.75} cy={-H + 10} r="1.4" fill="#f7e9e2" opacity="0.45" />
      </g>
      <line
        x1={top.x}
        y1={top.y - H}
        x2={top.x + 5}
        y2={top.y - H - 13}
        stroke="#3a3142"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </g>
  );
}

export function Fridge() {
  const W = 1;
  const D = 0.7;
  const H = 42;
  const face = W * (TILE_W / 2);
  return (
    <g data-kitchen-material="gasketed-enamel">
      {/* enamel white by default, and it opts out of the tint like the other
          appliances — but stays tintable for a retro mint or coral one */}
      <TintedBox gx={0} gy={0} dx={W} dy={D} h={H} fallback="#e6e2dc" dark={0.3} mid={0.16} />
      <g transform={`translate(${project(0, D).x}, ${project(0, D).y}) skewY(${SKEW})`}>
        {/* Separate gasketed doors, proud handles and a recessed toe-kick.
            They read as assembled enamel panels instead of one toy block. */}
        <rect x="1.5" y={-H + 2} width={face - 3} height="11" fill="#fff" opacity="0.06"
          stroke="#000" strokeWidth="0.8" strokeOpacity="0.2" />
        <rect x="1.5" y={-H + 14} width={face - 3} height="28" fill="#fff" opacity="0.035"
          stroke="#000" strokeWidth="0.8" strokeOpacity="0.2" />
        <rect x={face - 6.3} y={-H + 4} width="1.3" height="7" fill="#9b9690" />
        <rect x={face - 6.3} y={-H + 17} width="1.3" height="14" fill="#9b9690" />
        <rect x={face - 6.8} y={-H + 4} width="0.7" height="7" fill="#fff" opacity="0.35" />
        <rect x={face - 6.8} y={-H + 17} width="0.7" height="14" fill="#fff" opacity="0.35" />
        <rect x="1.5" y="-4.3" width={face - 3} height="4.3" fill="#000" opacity="0.18" />
        {/* magnets — a bare fridge is a filing cabinet */}
        <rect x="4" y={-H + 19} width="4.5" height="5.5" rx="0.6" fill="#e8a3a8" />
        <circle cx="12" cy={-H + 22} r="1.7" fill="#7faf8f" />
      </g>
      <rect x="2.5" y="-1.5" width="3.5" height="2.2" fill="#696461" />
      <rect x="18" y="4.5" width="3.5" height="2.2" fill="#514d4b" />
    </g>
  );
}

export function Cushion() {
  const c = project(0.45, 0.45);
  return (
    <g>
      <SoftBox gx={0.05} gy={0.05} dx={0.8} dy={0.8} h={13} radius={0.2} fallback="#e8b04b" />
      <g transform="translate(0,-13)">
        {/* Piping round the top edge and a tufted centre — a floor cushion is
            sewn, and the seam is the only thing separating it from a crate. */}
        <polygon
          points={floorPatch(0.14, 0.14, 0.62, 0.62)}
          fill="none"
          stroke="#000"
          strokeWidth="0.9"
          opacity="0.16"
        />
      </g>
      <circle cx={c.x} cy={c.y - 13} r="2.6" fill="#000" opacity="0.22" />
      <circle cx={c.x} cy={c.y - 14} r="1.3" fill="#fff" opacity="0.12" />
    </g>
  );
}

export function Aquarium() {
  // A glass box of WATER, not a glowing plate: solid water faces inside a
  // barely-there glass shell, the top just a thin bright rim with a small
  // shimmer — the old filled top + big breathing oval read as a weird
  // floating disc (user feedback).
  const glass = isoBox(0.06, 0.06, 1.28, 0.58, 34);
  const water = isoBox(0.12, 0.12, 1.16, 0.46, 27);
  const c = project(0.7, 0.35);
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={1.4} dy={0.7} h={24} fallback="#3a3142" dark={0.35} mid={0.2} />
      <g transform="translate(0,-24)">
        {/* the water volume */}
        <polygon points={water.left} fill="#3d7c9e" opacity="0.85" />
        <polygon points={water.right} fill="#346a88" opacity="0.9" />
        {/* seaweed + fish live inside it */}
        <path
          d={`M ${c.x - 14} ${c.y} q -3 -12 2 -22 q 4 8 1 22 z`}
          fill="#3f7f63"
          opacity="0.85"
        />
        <g className="room-sway" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
          <ellipse cx={c.x + 4} cy={c.y - 18} rx="5" ry="3" fill="#e8b04b" />
          <polygon points={`${c.x + 9},${c.y - 18} ${c.x + 13},${c.y - 21} ${c.x + 13},${c.y - 15}`} fill="#e8b04b" />
          <ellipse cx={c.x - 4} cy={c.y - 9} rx="4" ry="2.4" fill="#d98a93" />
          <polygon points={`${c.x},${c.y - 9} ${c.x + 4},${c.y - 11.5} ${c.x + 4},${c.y - 6.5}`} fill="#d98a93" />
        </g>
        {/* bubbles drifting up the tank */}
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            className="bubble-rise"
            cx={c.x - 10 + i * 9}
            cy={c.y - 4}
            r={1.3 + (i % 2) * 0.5}
            fill="#cbe8ef"
            style={{ animationDelay: `calc(var(--phase, 0s) + ${i * 1.6}s)` }}
          />
        ))}
        {/* water surface + a soft shimmer drifting on it */}
        <polygon points={water.top} fill="#7fc4d8" opacity="0.5" />
        <ellipse cx={c.x + 3} cy={c.y - 26} rx="8" ry="3" fill="#fff" opacity="0.16" className="room-breathe" />
        {/* the glass shell: faint faces, a bright rim, a corner glint */}
        <polygon points={glass.left} fill="#cbe8ef" opacity="0.07" />
        <polygon points={glass.right} fill="#cbe8ef" opacity="0.12" />
        <polygon points={glass.top} fill="none" stroke="#cbe8ef" strokeWidth="1.3" opacity="0.55" />
        <line
          x1={glass.corners.C.x}
          y1={glass.corners.C.y}
          x2={glass.corners.C.x}
          y2={glass.corners.C.y - 34}
          stroke="#fff"
          strokeWidth="1"
          opacity="0.25"
        />
      </g>
    </g>
  );
}

/** Swivel chair: a star base on castors, which is the silhouette that
 *  separates it from the wooden one at a glance. */
/** Nothing in the room is squashy, so this is all ellipses — no flat faces
 *  anywhere, which is exactly what makes it read as beans and not a box. */
export function Beanbag() {
  const c = project(0.55, 0.55);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-4" rx="24" ry="12" style={tinted("#9b8bd6")} />
      <ellipse cx="0" cy="-4" rx="24" ry="12" fill="#000" opacity="0.3" />
      <ellipse cx="0" cy="-10" rx="23" ry="11.5" style={tinted("#9b8bd6")} />
      <ellipse cx="-3" cy="-15" rx="15.5" ry="7.5" style={tinted("#9b8bd6")} />
      <ellipse cx="-3" cy="-15" rx="15.5" ry="7.5" fill="#fff" opacity="0.1" />
      <path d="M-19 -11 q19 -9 38 0" fill="none" stroke="#000" strokeWidth="0.9" opacity="0.15" />
    </g>
  );
}

export function Guitar() {
  const c = project(0.25, 0.2);
  return (
    <g transform={`translate(${c.x}, ${c.y}) rotate(-9)`}>
      <ellipse cx="0" cy="-12" rx="11" ry="12.5" style={tinted("#c98a4b")} />
      <ellipse cx="0" cy="-21" rx="8.5" ry="9" style={tinted("#c98a4b")} />
      <ellipse cx="-4" cy="-16" rx="5" ry="7" fill="#fff" opacity="0.07" />
      <circle cx="0" cy="-16" r="3.4" fill="#241d33" />
      <rect x="-2.2" y="-52" width="4.4" height="33" fill="#6b4a39" />
      <rect x="-3.4" y="-58" width="6.8" height="7" rx="1.4" fill="#3a3142" />
      <line x1="0" y1="-50" x2="0" y2="-7" stroke="#f7e9e2" strokeWidth="0.5" opacity="0.45" />
    </g>
  );
}

/** Deliberately `tintable: false` in the catalog — a stack of books whose
 *  spines are all one colour is a brick. */
export function BookStack() {
  const layer = (gx, gy, dx, dy, h, fill) => (
    <TintedBox gx={gx} gy={gy} dx={dx} dy={dy} h={h} fallback={fill} tint={false} dark={0.3} mid={0.16} />
  );
  return (
    <g>
      {layer(0.02, 0.02, 0.46, 0.36, 3.4, "#5b6b9b")}
      <g transform="translate(0,-3.4)">
        {layer(0.06, 0.05, 0.4, 0.32, 3, "#7faf8f")}
        <g transform="translate(0,-3)">
          {layer(0.03, 0.04, 0.44, 0.34, 3.2, "#cf8f93")}
          <g transform="translate(0,-3.2)">
            {layer(0.08, 0.07, 0.36, 0.28, 2.8, "#e8b04b")}
          </g>
        </g>
      </g>
    </g>
  );
}

export function Cactus() {
  const c = project(0.25, 0.25);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <g transform={`translate(${-c.x}, ${-c.y})`}>
        <PlantPot foot={0.5} h={11} />
      </g>
      <g transform="translate(0,-11)">
        <rect x="-4.5" y="-27" width="9" height="27" rx="4.5" fill="#4f8f6a" />
        <rect x="-4.5" y="-27" width="4" height="27" rx="4" fill="#fff" opacity="0.09" />
        <rect x="-11" y="-19" width="6.5" height="6" rx="3" fill="#4f8f6a" />
        <rect x="-11" y="-22" width="4.5" height="8" rx="2.2" fill="#4f8f6a" />
        <rect x="4.5" y="-15" width="6" height="5.5" rx="2.7" fill="#3f7f63" />
        <rect x="7" y="-21" width="4.5" height="8" rx="2.2" fill="#3f7f63" />
        <path d="M-1.8 -24 Q-3 -15 -2 0 M1.4 -24 Q3 -15 2 0 M-8.8 -20 L-8.8 -16 M9.2 -19 L9.2 -14"
          fill="none" stroke="#b7c894" strokeWidth="0.65" opacity="0.65" />
        {[-21, -15, -9].map((y) => <g key={y} stroke="#efe4c5" strokeWidth="0.6" opacity="0.65">
          <path d={`M-4 ${y} l-1.8 -1 M4 ${y + 2} l1.8 -1`} />
        </g>)}
      </g>
    </g>
  );
}

export function Terrarium() {
  const c = project(0.3, 0.3);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="10" ry="5" style={tinted("#8f5d49")} />
      <ellipse cx="0" cy="-1" rx="10" ry="5" fill="#000" opacity="0.3" />
      {/* soil, then the glass dome over it */}
      <path d="M-9 -3 a9 4.5 0 0 0 18 0 l0 -4 a9 4.5 0 0 1 -18 0 z" fill="#3a2a24" />
      <path d="M-6 -6 q3 -7 6 -1 q2 -6 5 0 q-1 4 -5 5 q-5 -1 -6 -4 z" fill="#3f7f63" />
      <circle cx="2" cy="-9" r="1.6" fill="#e8a3a8" />
      <path d="M-10 -6 a10 13 0 0 1 20 0 l0 1 a10 5 0 0 1 -20 0 z" fill="#cbe8ef" opacity="0.22" />
      <path d="M-7 -8 a10 13 0 0 1 4 -8" fill="none" stroke="#fff" strokeWidth="1.4" opacity="0.35" strokeLinecap="round" />
    </g>
  );
}

/** layer -1 in the catalog, which puts it on the cat's list of soft spots —
 *  drop one down and the cat will eventually curl up in it. */
export function PetBed() {
  const c = project(0.55, 0.45);
  return (
    <g>
      <g transform={`translate(${c.x}, ${c.y})`}>
        <ellipse cx="0" cy="0" rx="26" ry="14" style={tinted("#9b8bd6")} />
        <ellipse cx="0" cy="0" rx="26" ry="14" fill="#000" opacity="0.2" />
        <ellipse cx="0" cy="-2.5" rx="26" ry="14" style={tinted("#9b8bd6")} />
        <ellipse cx="0" cy="-3" rx="19" ry="9.5" fill="#000" opacity="0.22" />
        <ellipse cx="0" cy="-3.5" rx="18" ry="9" fill="#f2e9dd" opacity="0.5" />
        {/* stitch ring on the bolster + a few fleece tufts on the pad — it
            had less texture than the pouf at twice the size */}
        <ellipse cx="0" cy="-2.7" rx="22.5" ry="11.7" fill="none" stroke="#000" opacity="0.13" strokeWidth="1" strokeDasharray="2.5 2.5" />
        <path
          d="M-8 -3.5 q2 -2.2 4 0 M2 -6.5 q2 -2.2 4 0 M-2 -0.5 q2 -2.2 4 0 M7 -2.5 q1.6 -1.8 3.2 0"
          stroke="#000"
          opacity="0.08"
          fill="none"
          strokeWidth="1"
        />
        <ellipse cx="-4" cy="-6" rx="9" ry="4" fill="#fff" opacity="0.12" />
      </g>
    </g>
  );
}

export function Mug() {
  const c = project(0.15, 0.15);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="5" ry="2.6" style={tinted("#f2e9dd")} />
      <ellipse cx="0" cy="-1" rx="5" ry="2.6" fill="#000" opacity="0.3" />
      <rect x="-5" y="-9" width="10" height="8" style={tinted("#f2e9dd")} />
      <rect x="-5" y="-9" width="10" height="8" fill="#000" opacity="0.14" />
      <path d="M5 -7.5 q4 1.5 0 5" fill="none" style={{ stroke: "var(--tint, #f2e9dd)" }} strokeWidth="1.6" />
      <ellipse cx="0" cy="-9" rx="5" ry="2.6" style={tinted("#f7f2ea")} />
      <ellipse cx="0" cy="-9" rx="3.6" ry="1.8" fill="#5a3a24" />
      <SteamWisps y={-11} scale={0.8} />
    </g>
  );
}

export function Flowers() {
  const c = project(0.35, 0.3);
  return (
    <g transform={`translate(${c.x}, ${c.y})`} data-contact-structure="wildflowers">
      {/* The soil and foreground grass overlap every stem end. Without that
          contact the cluster reads as cut flowers suspended above the tile. */}
      <path
        data-contact-part="soil-patch"
        d="M-14 0 Q-8 -5 -1 -3 Q6 -6 13 -1 Q10 4 3 5 Q-5 6 -14 0 Z"
        fill="#604934"
      />
      <path d="M-12 0 Q-6 -3 0 -2 Q7 -4 11 -1 Q6 2 0 3 Q-7 3 -12 0 Z" fill="#7b6244" />
      {[
        [-9, -2, "#e8a3a8"],
        [0, -5, "#e8b04b"],
        [8, -1, "#9b8bd6"],
        [-3, 1, "#f2e9dd"],
      ].map(([x, dy, fill]) => (
        <g key={`${x}-${dy}`}>
          <path d={`M${x} ${dy} q1 -8 0 -13`} stroke="#3f7f63" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <path
            d={`M${x - 0.2} ${dy - 6} q${x < 0 ? -5 : 5} -3 ${x < 0 ? -6 : 6} 1 q${x < 0 ? 4 : -4} 0 ${x < 0 ? 6 : -6} -1 z`}
            fill="#4f8c6e"
          />
          <g className="room-sway">
            {[0, 72, 144, 216, 288].map((deg) => {
              const r = (deg * Math.PI) / 180;
              return (
                <ellipse
                  key={deg}
                  cx={x + Math.cos(r) * 2.6}
                  cy={dy - 13 + Math.sin(r) * 2}
                  rx="2.2"
                  ry="1.6"
                  style={tinted(fill)}
                />
              );
            })}
            <circle cx={x} cy={dy - 13} r="1.5" fill="#ffe9b0" />
          </g>
        </g>
      ))}
      <path
        data-contact-part="grass-overlap"
        d="M-12 1 l2 -7 l1 7 l4 -5 l-1 6 l5 -5 l-2 6 l6 -5 l-2 6 l6 -5 l-1 5 l5 -4"
        fill="none"
        stroke="#3f7f63"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </g>
  );
}

/** Birdcage on a stand — domed, with a live little occupant. */
export function Birdcage() {
  const c = project(0.3, 0.3);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="9" ry="4.5" style={tinted("#8a7ac2")} />
      <ellipse cx="0" cy="-1" rx="9" ry="4.5" fill="#000" opacity="0.3" />
      <rect x="-1.6" y="-34" width="3.2" height="33" style={tinted("#8a7ac2")} />
      <rect x="-1.6" y="-34" width="3.2" height="33" fill="#000" opacity="0.22" />
      {/* cage: floor pan, dome, bars, ring on top */}
      <ellipse cx="0" cy="-34" rx="13" ry="6" style={tinted("#8a7ac2")} />
      <path d="M-13 -34 a13 13 0 0 1 26 0" fill="#2f2540" opacity="0.22" />
      <path d="M-13 -34 a13 13 0 0 1 26 0" fill="none" style={{ stroke: "var(--tint, #8a7ac2)" }} strokeWidth="2" />
      {[-9, -4.5, 0, 4.5, 9].map((x) => (
        <line
          key={x}
          x1={x}
          y1={-34}
          x2={x * 0.62}
          y2={-34 - Math.sqrt(Math.max(0, 169 - x * x)) * 0.78}
          style={{ stroke: "var(--tint, #8a7ac2)" }}
          strokeWidth="1.1"
          opacity="0.75"
        />
      ))}
      <path d="M-3 -47 a3 3 0 0 1 6 0" fill="none" style={{ stroke: "var(--tint, #8a7ac2)" }} strokeWidth="1.6" />
      {/* perch + bird */}
      <line x1="-7" y1="-40" x2="7" y2="-40" stroke="#a87f5f" strokeWidth="1.4" />
      {/* The bird is alive, so it SCALES — it used to pulse opacity like a lamp
          pool, i.e. go translucent on its perch. Origin bottom keeps its feet
          planted rather than the whole bird growing about its middle. */}
      <g className="body-breathe" style={{ transformBox: "fill-box", transformOrigin: "center bottom" }}>
        <ellipse cx="1" cy="-43.5" rx="4" ry="3.4" fill="#e8b04b" />
        <circle cx="-2.2" cy="-46" r="2.6" fill="#e8b04b" />
        <circle cx="-3" cy="-46.6" r="0.7" fill="#2b2350" />
        <path d="M-4.6 -45.8 l-2 0.9 l2 0.9 z" fill="#cf8f93" />
        <path d="M2 -44 q4 1 5 3" fill="none" stroke="#e8b04b" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </g>
  );
}

/** Desk globe: sphere, tilted meridian ring, little foot. Stacks onto a desk. */
export function Globe() {
  const c = project(0.22, 0.22);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="6" ry="3" fill="#5c3a2c" />
      <rect x="-1.2" y="-8" width="2.4" height="7" fill="#5c3a2c" />
      <g transform="rotate(-16)">
        <circle cx="0" cy="-16" r="8.2" style={tinted("#5b6b9b")} />
        {/* continents: three blobs, no geography implied */}
        <path d="M-5 -19 q3 -3 6 -1 q2 3 -1 4 q-4 1 -5 -3 z" fill="#7faf8f" opacity="0.9" />
        <path d="M1 -13 q4 -2 5 1 q0 3 -3 3 q-3 0 -2 -4 z" fill="#7faf8f" opacity="0.9" />
        <ellipse cx="-4" cy="-12.5" rx="2.6" ry="1.6" fill="#7faf8f" opacity="0.8" />
        <ellipse cx="-3" cy="-19" rx="3" ry="1.8" fill="#fff" opacity="0.16" />
        <circle cx="0" cy="-16" r="8.2" fill="none" stroke="#000" opacity="0.18" strokeWidth="0.8" />
        {/* meridian ring, open at the front so it reads as a ring not an outline */}
        <path d="M0 -25.4 a9.6 9.6 0 1 0 0.01 0" fill="none" stroke="#e8b04b" strokeWidth="1.6" opacity="0.9" />
      </g>
    </g>
  );
}

/** Chess set mid-game. Inherently two-coloured, hence tintable: false. */
export function ChessSet() {
  const S = 0.6;
  const D = 0.5;
  return (
    <g>
      <polygon points={floorPatch(0, 0, S, D)} fill="#f2e7dc" />
      {Array.from({ length: 4 }, (_, r) =>
        Array.from({ length: 4 }, (_, f) =>
          (r + f) % 2 ? (
            <polygon
              key={`${r}-${f}`}
              points={floorPatch((f * S) / 4, (r * D) / 4, S / 4, D / 4)}
              fill="#4a3a5b"
            />
          ) : null
        )
      )}
      <polygon points={floorPatch(0, 0, S, D)} fill="none" stroke="#5c3a2c" strokeWidth="1.4" />
      {/* a handful of pieces, light and dark, mid-game rather than set up */}
      {[
        [0.1, 0.12, "#f7e9e2", 7],
        [0.3, 0.1, "#f7e9e2", 5],
        [0.44, 0.3, "#2b2350", 7],
        [0.22, 0.38, "#2b2350", 5],
        [0.5, 0.14, "#f7e9e2", 5],
      ].map(([gx, gy, fill, h]) => {
        const p = project(gx, gy);
        return (
          <g key={`${gx}-${gy}`}>
            <ellipse cx={p.x} cy={p.y} rx="2.6" ry="1.3" fill="#000" opacity="0.22" />
            <path
              d={`M${p.x - 2.2} ${p.y} q0.6 -${h * 0.5} 2.2 -${h} q1.6 ${h * 0.5} 2.2 ${h} z`}
              fill={fill}
            />
            <circle cx={p.x} cy={p.y - h} r="1.5" fill={fill} />
          </g>
        );
      })}
    </g>
  );
}
