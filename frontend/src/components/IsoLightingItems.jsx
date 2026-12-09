import { SKEW, project } from '../lib/iso';
import { tinted } from '../lib/tint';
import { TintedBox } from './IsoItemPrimitives';
import { HearthEmbers } from './IsoAmbientEffects';

/**
 * A loose strand of warm fairy lights for everyday rooms. The broad halos are
 * deliberately faint: the catalog supplies only a dim ambient light pass,
 * while these shapes make each bulb remain readable against the wall.
 */
export function FairyLights({ lit = true }) {
  const bulbs = [
    [4, -82],
    [13, -76],
    [23, -72],
    [33, -74],
    [43, -80],
    [53, -76],
    [63, -82],
  ];

  return (
    <g transform={`skewY(${SKEW})`} data-fairy-lights="true" data-lit={lit ? "true" : "false"}>
      <path
        d="M0 -84 Q17 -68 34 -76 Q51 -68 68 -84"
        fill="none"
        stroke="#554c48"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {bulbs.map(([x, y], index) => (
        <g key={x}>
          <path d={`M${x} ${y - 3} v3`} stroke="#554c48" strokeWidth="1" />
          <circle
            className={lit ? "room-breathe" : undefined}
            cx={x}
            cy={y + 1.5}
            r="5"
            fill="#ffd995"
            opacity={lit ? 0.12 : 0}
            style={{ animationDelay: `calc(var(--phase, 0s) - ${index * 0.31}s)` }}
          />
          <circle cx={x} cy={y + 1.5} r="1.75" fill={lit ? "#ffe4a8" : "#625b58"} />
          <circle cx={x - 0.5} cy={y + 1} r="0.55" fill={lit ? "#fff7d8" : "#8a817d"} />
        </g>
      ))}
    </g>
  );
}

// A lamp's shade is fabric, and its stem and fittings stay warm wood/metal.

export function FloorLamp() {
  const c = project(0.4, 0.4);
  const H = 76;
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      {/* weighted base + pole */}
      <ellipse cx="0" cy="0" rx="9" ry="4.5" fill="#6b4a39" />
      <ellipse cx="0" cy="0" rx="9" ry="4.5" fill="#000" opacity="0.3" />
      <rect x="-1.5" y={-H} width="3" height={H} fill="#6b4a39" />
      <rect x="-1.5" y={-H} width="3" height={H} fill="#000" opacity="0.15" />
      {/* shade: a truncated cone, wider at the bottom */}
      <path d={`M-9 ${-H} L9 ${-H} L14 ${-H + 21} L-14 ${-H + 21} Z`} style={tinted("#f2e0c8")} />
      <path d={`M0 ${-H} L9 ${-H} L14 ${-H + 21} L0 ${-H + 21} Z`} fill="#000" opacity="0.16" />
      <ellipse cx="0" cy={-H} rx="9" ry="3.4" style={tinted("#f7f2ea")} />
      {/* Broad pleats and a lower binding turn the shade into fabric. */}
      <path d={`M-5 ${-H + 1} L-8 ${-H + 19} M0 ${-H + 1} V${-H + 19}
        M5 ${-H + 1} L8 ${-H + 19}`} fill="none" stroke="#9e886a" strokeWidth="0.75" opacity="0.3" />
      <path d={`M-14 ${-H + 20} Q0 ${-H + 25} 14 ${-H + 20}`}
        fill="none" stroke="#b09b76" strokeWidth="1.1" opacity="0.55" />
      <rect x="-2.2" y={-H + 27} width="4.4" height="4" rx="0.8" fill="#b99b62" />
      {/* the light itself, spilling from the open bottom */}
      <ellipse
        cx="0"
        cy={-H + 21}
        rx="14"
        ry="5.4"
        fill="#ffe9b0"
        opacity="0.6"
        className="room-breathe"
      />
      <ellipse cx="0" cy={-H + 25} rx="9" ry="3.6" fill="#ffe9b0" opacity="0.3" className="room-breathe" />
    </g>
  );
}

// Shaded box helper: every face gets the tint, with translucent black
// overlays for depth so ANY chosen colour reads correctly. A thin light
// catch runs along the top-front edges — the cheap bevel that stops a
// flat-shaded box reading as cardboard (user feedback: "too blocky").

// ---- more light --------------------------------------------------------- //
// None of these draw their own pool on the floor. Light is cast by the SCENE
// from the catalog's `glow` field, so every source dims together at noon —
// sprites that lit themselves stayed bright at midday and read as stickers.

export function TableLamp() {
  const c = project(0.225, 0.225);
  return <g transform={`translate(${c.x}, ${c.y})`}>
    <ellipse cy="-1" rx="7" ry="3.4" fill="#6b4a39" />
    <ellipse cy="-2" rx="6.2" ry="2.7" fill="#9b7950" />
    <path d="M-1.6 -3 L-1.1 -18 L1.1 -18 L1.6 -3 Z" fill="#9b7950" />
    {/* Stained-glass petals framed in bronze, like the window-desk reference.
        The main glass takes the user's tint; the lower amber panes stay warm. */}
    <path d="M-9 -15 L-6.5 -25 Q0 -29 6.5 -25 L9 -15 Q0 -11 -9 -15 Z" style={tinted("#b7a76a")} />
    <path d="M-9 -15 L-4 -19 L0 -15 L4 -19 L9 -15 Q0 -11 -9 -15 Z" fill="#dfad66" />
    <path d="M-9 -15 L-6.5 -25 Q0 -29 6.5 -25 L9 -15 Q0 -11 -9 -15 Z
      M-6.5 -25 L-4 -19 L-4 -13 M0 -27 L0 -15 M6.5 -25 L4 -19 L4 -13
      M-9 -15 L-4 -19 L0 -15 L4 -19 L9 -15" fill="none" stroke="#775b3f" strokeWidth="0.85" />
    <ellipse cy="-14" rx="7.4" ry="1.9" fill="#ffe9b0" opacity="0.55" className="room-breathe" />
    <path d="M5 -12 v6" stroke="#a88b50" strokeWidth="0.65" />
    <circle cx="5" cy="-5.5" r="0.8" fill="#a88b50" />
  </g>;
}

export function Candelabra() {
  // Three candles on a branched stand — the staggered heights are what stop it
  // reading as a fork.
  const c = project(0.25, 0.25);
  const arm = (x, h) => (
    <g key={x}>
      <path
        d={`M0 -12 Q ${x * 0.7} ${-14 - h * 0.3} ${x} ${-14 - h * 0.55}`}
        fill="none"
        stroke="#c9a227"
        strokeWidth="1.6"
      />
      <rect x={x - 2.2} y={-16 - h * 0.55} width="4.4" height={h * 0.4} rx="1" fill="#f7e9e2" />
      <path
        d={`M${x} ${-18 - h * 0.55} q2.2 2.2 0 4.4 q-2.2 -2.2 0 -4.4`}
        fill="#ffb347"
        className="room-flicker"
      />
    </g>
  );
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="7.5" ry="3.6" fill="#000" opacity="0.28" />
      <ellipse cx="0" cy="-2.5" rx="6.5" ry="3" fill="#c9a227" />
      <rect x="-1.2" y="-14" width="2.4" height="12" fill="#c9a227" />
      {arm(-7, 14)}
      {arm(7, 14)}
      {arm(0, 26)}
    </g>
  );
}

export function PaperLantern() {
  // A standing rice-paper globe. It was a pointed bullet before, which read as
  // a missile — a lantern is a barrel: flat caps top and bottom with the
  // widest point in the middle, and horizontal ribs to say "paper over a
  // frame".
  const c = project(0.35, 0.35);
  const BOT = -15;
  const TOP = -66;
  const R = 13;
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="8" ry="3.8" fill="#000" opacity="0.3" />
      <ellipse cx="0" cy="-2" rx="7" ry="3.2" fill="#3a2a24" />
      <rect x="-1.2" y={BOT} width="2.4" height={-BOT - 2} fill="#3a2a24" />
      <path
        d={`M-5 ${BOT} Q ${-R} ${BOT} ${-R} ${(BOT + TOP) / 2} Q ${-R} ${TOP} -5 ${TOP} L5 ${TOP} Q ${R} ${TOP} ${R} ${(BOT + TOP) / 2} Q ${R} ${BOT} 5 ${BOT} Z`}
        style={tinted("#f7e9e2")}
      />
      <path
        d={`M-5 ${BOT} Q ${-R} ${BOT} ${-R} ${(BOT + TOP) / 2} Q ${-R} ${TOP} -5 ${TOP} L-3 ${TOP} L-3 ${BOT} Z`}
        fill="#fff"
        opacity="0.22"
      />
      <path
        d={`M5 ${BOT} Q ${R} ${BOT} ${R} ${(BOT + TOP) / 2} Q ${R} ${TOP} 5 ${TOP} L3 ${TOP} L3 ${BOT} Z`}
        fill="#000"
        opacity="0.12"
      />
      {[0.2, 0.4, 0.6, 0.8].map((t) => {
        const y = BOT + (TOP - BOT) * t;
        const rr = R * (0.55 + 0.45 * Math.sin(Math.PI * t));
        return <ellipse key={t} cx="0" cy={y} rx={rr} ry="1.6" fill="none" stroke="#000" strokeWidth="0.7" opacity="0.14" />;
      })}
      <ellipse cx="0" cy={TOP} rx="5.5" ry="2" fill="#3a2a24" />
      <ellipse cx="0" cy={BOT} rx="5.5" ry="2" fill="#3a2a24" opacity="0.8" />
      <ellipse cx="0" cy={(BOT + TOP) / 2} rx="7" ry="14" fill="#ffe9b0" opacity="0.28" />
    </g>
  );
}

export function Sconce() {
  // Drawn in the wall's own skewed plane, like a picture frame. It was a thin
  // bracket before and vanished at room scale; the readable version is a
  // half-cup uplighter with a bright rim, because the CUP is the silhouette.
  const cx = 10;
  const Y = -58;
  return (
    <g transform={`skewY(${SKEW})`}>
      {/* the wash up the wall above it, under everything else */}
      <path d={`M${cx - 9} ${Y} L${cx - 14} ${Y - 26} L${cx + 14} ${Y - 26} L${cx + 9} ${Y} Z`} fill="#ffe9b0" opacity="0.1" />
      <path d={`M${cx - 8} ${Y + 4} L${cx - 12} ${Y + 28} L${cx + 12} ${Y + 28} L${cx + 8} ${Y + 4} Z`} fill="#ffe9b0" opacity="0.07" />
      {/* backplate + arm */}
      <rect x={cx - 2.5} y={Y + 4} width="5" height="13" rx="1.5" style={tinted("#c9a227")} />
      <rect x={cx - 2.5} y={Y + 4} width="2" height="13" fill="#fff" opacity="0.2" />
      {/* the cup, open at the top */}
      <path d={`M${cx - 10} ${Y - 2} Q ${cx} ${Y + 12} ${cx + 10} ${Y - 2} Z`} style={tinted("#c9a227")} />
      <path d={`M${cx - 10} ${Y - 2} Q ${cx} ${Y + 12} ${cx} ${Y + 6} L${cx} ${Y - 2} Z`} fill="#000" opacity="0.18" />
      <ellipse cx={cx} cy={Y - 2} rx="10" ry="2.6" fill="#f7e9e2" />
      <ellipse cx={cx} cy={Y - 3} rx="7" ry="1.8" fill="#ffe9b0" />
      <ellipse cx={cx} cy={Y - 6} rx="4.5" ry="4" fill="#ffe9b0" opacity="0.55" />
    </g>
  );
}

export function Pendant() {
  // Hangs from the top of the wall on a flex, like the hanging plant. A cone
  // shade, not the shallow dish it started as — that read as a flying saucer.
  const cx = 13;
  const Y = -62;
  return (
    <g transform={`skewY(${SKEW})`}>
      <rect x={cx - 0.7} y="-116" width="1.4" height={116 + Y - 16} fill="#3a2a24" opacity="0.85" />
      <path d={`M${cx - 13} ${Y} L${cx - 4} ${Y - 20} L${cx + 4} ${Y - 20} L${cx + 13} ${Y} Z`} style={tinted("#3a3142")} />
      <path d={`M${cx - 13} ${Y} L${cx - 4} ${Y - 20} L${cx} ${Y - 20} L${cx} ${Y} Z`} fill="#fff" opacity="0.13" />
      <ellipse cx={cx} cy={Y} rx="13" ry="3.6" fill="#f7e9e2" />
      <ellipse cx={cx} cy={Y} rx="9" ry="2.4" fill="#ffe9b0" />
      <circle cx={cx} cy={Y + 3} r="3.2" fill="#ffe9b0" opacity="0.9" />
      {/* the cone of light it drops onto whatever is under it */}
      <path d={`M${cx - 12} ${Y + 3} L${cx - 20} ${Y + 40} L${cx + 20} ${Y + 40} L${cx + 12} ${Y + 3} Z`} fill="#ffe9b0" opacity="0.08" />
    </g>
  );
}

// ---- newer decorations -------------------------------------------------- //

export function Fireplace() {
  // Stone body with a wooden mantel slab; the firebox opening sits on the
  // front-left face (same skew trick as the bookshelf's books). Flames are
  // CSS loops; the warm pool on the floor breathes with them.
  const up = (p, h) => `${p.x},${p.y - h}`;
  const A = project(-0.05, -0.05);
  const B = project(1.65, -0.05);
  const C = project(1.65, 0.75);
  const D = project(-0.05, 0.75);
  return (
    <g>
      <TintedBox gx={0} gy={0} dx={1.6} dy={0.7} h={56} fallback="#8d8178" dark={0.36} mid={0.2} />
      {/* mantel slab, slightly proud of the body */}
      <polygon points={`${up(D, 64)} ${up(C, 64)} ${up(C, 58)} ${up(D, 58)}`} style={tinted("#6b4a39")} />
      <polygon points={`${up(D, 64)} ${up(C, 64)} ${up(C, 58)} ${up(D, 58)}`} fill="#000" opacity="0.18" />
      <polygon points={`${up(B, 64)} ${up(C, 64)} ${up(C, 58)} ${up(B, 58)}`} style={tinted("#6b4a39")} />
      <polygon points={`${up(B, 64)} ${up(C, 64)} ${up(C, 58)} ${up(B, 58)}`} fill="#000" opacity="0.3" />
      <polygon points={`${up(A, 64)} ${up(B, 64)} ${up(C, 64)} ${up(D, 64)}`} style={tinted("#6b4a39")} />
      {/* front face: stones + the arched firebox */}
      <g transform={`translate(${project(0, 0.7).x}, ${project(0, 0.7).y}) skewY(${SKEW})`}>
        <rect x="3" y="-52" width="10" height="5" rx="2" fill="#000" opacity="0.1" />
        <rect x="24" y="-50" width="11" height="5" rx="2" fill="#000" opacity="0.1" />
        <rect x="14" y="-45" width="10" height="5" rx="2" fill="#000" opacity="0.08" />
        <path d="M8 -6 v-22 a11 11 0 0 1 22 0 v22 z" fill="#1c1210" />
        <path d="M8 -6 v-22 a11 11 0 0 1 22 0 v22 z" fill="none" stroke="#000" strokeWidth="1.5" opacity="0.3" />
        {/* embers + logs */}
        <rect x="12" y="-10" width="15" height="3.5" rx="1.7" fill="#4a3226" />
        <rect x="14" y="-13" width="11" height="3.5" rx="1.7" fill="#5a3d2c" />
        <ellipse cx="19" cy="-12" rx="9" ry="6" fill="#ff9c5a" opacity="0.28" />
        {/* the flames dance out of phase */}
        <path className="flame-dance" d="M19 -13 q-6 -9 0 -20 q6 11 0 20 z" fill="#ffb45e" />
        <path className="flame-dance" style={{ animationDelay: "calc(var(--phase, 0s) + 0.5s)" }} d="M14.5 -13 q-4 -5 -1.5 -12 q4.5 7 1.5 12 z" fill="#e8874b" />
        <path className="flame-dance" style={{ animationDelay: "calc(var(--phase, 0s) + 0.9s)" }} d="M23.5 -13 q4 -6 1.5 -13 q-4.5 7 -1.5 13 z" fill="#ffd76a" />
        <HearthEmbers />
      </g>
    </g>
  );
}

export function Candle() {
  const c = project(0.2, 0.2);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-19" rx="9" ry="11" fill="#ffe9b0" opacity="0.14" />
      <ellipse cx="0" cy="-1" rx="5" ry="2.6" style={tinted("#f2e0c8")} />
      <ellipse cx="0" cy="-1" rx="5" ry="2.6" fill="#000" opacity="0.3" />
      <rect x="-5" y="-13" width="10" height="12" style={tinted("#f2e0c8")} />
      <rect x="-5" y="-13" width="10" height="12" fill="#000" opacity="0.12" />
      <ellipse cx="0" cy="-13" rx="5" ry="2.6" style={tinted("#f2e0c8")} />
      {/* a wax drip down the front */}
      <path d="M-2.5 -12 q-0.8 3.5 0 5.5 q1.4 -0.5 1.2 -3 z" fill="#fff" opacity="0.35" />
      <path className="flame-dance" d="M0 -15 q-2.6 -4.5 0 -9 q2.6 4.5 0 9 z" fill="#ffd76a" />
    </g>
  );
}

export function DeskLamp() {
  const c = project(0.2, 0.2);
  const H = 23;
  const METAL = "#665a70";
  return (
    <g transform={`translate(${c.x}, ${c.y})`} data-contact-structure="desk-lamp">
      <ellipse cx="0" cy="0" rx="6" ry="3" style={tinted(METAL)} />
      <ellipse cx="0" cy="0" rx="6" ry="3" fill="#000" opacity="0.3" />
      <path
        d={`M0 -1 L-3 ${-H} L7 ${-H - 4}`}
        fill="none"
        style={{ stroke: `var(--tint, ${METAL})` }}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={`M2 ${-H - 9} L12 ${-H - 3} L8 ${-H + 3} L-1 ${-H - 3} Z`} style={tinted(METAL)} />
      <path d={`M2 ${-H - 9} L12 ${-H - 3}`} fill="none" stroke="#fff3e0" strokeWidth="0.8" opacity="0.16" />
      <path d={`M1 ${-H - 2} L7 ${-H + 1}`} fill="none" stroke="#fff3e0" strokeWidth="0.8" opacity="0.28" />
      <circle cx="-3" cy={-H} r="2" style={tinted(METAL)} />
      <circle cx="-3" cy={-H} r="0.65" fill="#c3a56c" />
      {/* The shade overlaps the arm, but a visible pivot is what makes the
          two silhouettes read as one articulated object rather than a gap. */}
      <circle data-contact-part="shade-hinge" cx="7" cy={-H - 4} r="2.15" style={tinted(METAL)} />
      <circle cx="7" cy={-H - 4} r="0.7" fill="#c3a56c" />
      <circle cx="0" cy="-4" r="1.5" style={tinted(METAL)} />
      <circle cx="0" cy="-4" r="0.55" fill="#c3a56c" />
      <ellipse cx="8" cy={-H + 2} rx="5" ry="2.6" fill="#ffe9b0" opacity="0.75" className="room-breathe" />
    </g>
  );
}

export function LightJar() {
  const c = project(0.2, 0.2);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="6" ry="3" fill="#cbe8ef" opacity="0.3" />
      <path d="M-6 -2 l0 -10 a6 3 0 0 1 12 0 l0 10 a6 3 0 0 1 -12 0 z" fill="#cbe8ef" opacity="0.22" />
      {/* Each bulb ADDS its own offset to the jar's phase (same trick as the
          string lights and the garland) — bare, all five shared one --phase
          and blinked as a single body, in the one item whose whole point is
          scattered twinkle. */}
      {[
        [-2.5, -5],
        [2, -7],
        [-1, -9],
        [3, -11],
        [-3, -12],
      ].map(([x, y], i) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="1.5"
          fill="#ffe9b0"
          className="room-twinkle"
          style={{ animationDelay: `calc(var(--phase, 0s) - ${((i * 13) % 37) / 10}s)` }}
        />
      ))}
      <ellipse cx="0" cy="-12" rx="6" ry="3" fill="none" stroke="#fff" strokeWidth="1" opacity="0.35" />
      <rect x="-4.5" y="-15" width="9" height="3" rx="1.2" style={tinted("#c98a4b")} />
    </g>
  );
}

export function LavaLamp() {
  // Tapered rocket silhouette — cone base, waisted glass, cone cap — which
  // nothing else in the catalog has. The WAX takes the tint (that's the part
  // you pick the lamp in); vessel and metal stay fixed, same bargain as the
  // shoe soles.
  const c = project(0.2, 0.2);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="6" ry="2.8" fill="#000" opacity="0.3" />
      <path d="M-5.5 -1.5 L-3 -8 L3 -8 L5.5 -1.5 Z" fill="#8a8494" />
      <path d="M-5.5 -1.5 L-3 -8 L0 -8 L0 -1.5 Z" fill="#fff" opacity="0.14" />
      <path d="M-4.5 -8 Q -5.5 -14 -2.2 -22 L2.2 -22 Q 5.5 -14 4.5 -8 Z" fill="#cbe8ef" opacity="0.25" />
      {/* the wax: a pool at the bottom, two risen blobs — drawn mid-float so
          the lamp reads as ON even before the glow pool sells it */}
      <path d="M-4.7 -8 Q 0 -12.5 4.7 -8 Z" style={tinted("#d98a93")} opacity="0.85" />
      <ellipse cx="-1" cy="-15" rx="2.1" ry="2.6" style={tinted("#d98a93")} opacity="0.8" />
      <ellipse cx="1.4" cy="-19.5" rx="1.4" ry="1.8" style={tinted("#d98a93")} opacity="0.75" />
      <ellipse cx="0" cy="-14" rx="3.4" ry="6" fill="#ffe9b0" opacity="0.25" />
      <path d="M-2.2 -22 L-1.4 -26 L1.4 -26 L2.2 -22 Z" fill="#8a8494" />
    </g>
  );
}

export function MushroomLamp() {
  // A toadstool nightlight: stem + a domed cap that OVERHANGS it — the
  // overhang is the silhouette; a cap flush with the stem is just a lamp.
  const c = project(0.225, 0.225);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-1" rx="6.5" ry="3" fill="#000" opacity="0.3" />
      <path d="M-2.6 -2 Q -3.4 -10 -2.2 -13 L2.2 -13 Q 3.4 -10 2.6 -2 Z" fill="#f2e9dd" />
      <path d="M-2.6 -2 Q -3.4 -10 -2.2 -13 L0 -13 L0 -2 Z" fill="#fff" opacity="0.3" />
      {/* light spills from UNDER the cap onto the stem — that's where a
          nightlight's bulb lives */}
      <ellipse cx="0" cy="-13" rx="7.5" ry="2.6" fill="#ffe9b0" opacity="0.5" />
      <path d="M-9 -14 Q -9 -24 0 -24 Q 9 -24 9 -14 Q 4 -16 0 -16 Q -4 -16 -9 -14 Z" style={tinted("#c25f5f")} />
      <path d="M-9 -14 Q -9 -24 0 -24 L0 -16 Q -4 -16 -9 -14 Z" fill="#fff" opacity="0.18" />
      {/* spots are translucent white so they read over any tint */}
      <ellipse cx="-3.6" cy="-20" rx="1.5" ry="1.1" fill="#fff" opacity="0.5" />
      <ellipse cx="2.8" cy="-21.5" rx="1.1" ry="0.9" fill="#fff" opacity="0.5" />
      <ellipse cx="4.6" cy="-17.5" rx="1" ry="0.8" fill="#fff" opacity="0.45" />
    </g>
  );
}

export function MoonLamp() {
  // The desk moon: a cratered globe on a little cradle. Fixed moon palette —
  // tintable: false in the catalog, because a green moon is not a moon.
  const c = project(0.175, 0.175);
  return (
    <g transform={`translate(${c.x}, ${c.y})`}>
      <ellipse cx="0" cy="-0.8" rx="5" ry="2.4" fill="#000" opacity="0.3" />
      <path d="M-4 -2 Q 0 -4.5 4 -2 L3 -0.5 L-3 -0.5 Z" fill="#6b5b52" />
      <circle cx="0" cy="-9" r="6" fill="#f4ecd8" />
      <circle cx="0" cy="-9" r="6" fill="#ffe9b0" opacity="0.35" />
      <ellipse cx="-2" cy="-10.5" rx="1.4" ry="1.1" fill="#d8c9a8" />
      <ellipse cx="1.8" cy="-8" rx="1" ry="0.8" fill="#d8c9a8" />
      <ellipse cx="0.4" cy="-11.6" rx="0.7" ry="0.6" fill="#d8c9a8" />
      {/* lit limb on the light side, the same side every glint in the room uses */}
      <path d="M-6 -9 A 6 6 0 0 1 0 -15" fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.4" />
    </g>
  );
}

export function NeonSign() {
  return (
    <g transform={`skewY(${SKEW})`}>
      {/* the glow is drawn twice: a wide soft pass, then the tube itself */}
      <path
        d="M4 -80 q6 -12 12 0 q6 12 12 0"
        fill="none"
        style={{ stroke: "var(--tint, #e8a3a8)" }}
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.25"
        className="room-breathe"
      />
      <path
        d="M4 -80 q6 -12 12 0 q6 12 12 0"
        fill="none"
        style={{ stroke: "var(--tint, #e8a3a8)" }}
        strokeWidth="2.4"
        strokeLinecap="round"
        className="room-breathe"
      />
      <path
        d="M4 -80 q6 -12 12 0 q6 12 12 0"
        fill="none"
        stroke="#fff"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.55"
      />
    </g>
  );
}
