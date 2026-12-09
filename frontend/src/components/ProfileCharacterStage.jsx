import { useI18n } from '../i18n/I18nProvider';
import { memo, useEffect, useRef, useState } from 'react';
import { Resident } from './character';

/**
 * The dressing-room stage has front, seated and back views. The seated view is
 * where sitting-style choices earn their slot; the side model still does not
 * meet the quality bar. Drag pans and the wheel zooms; the frame stays fixed
 * per zoom level so a slider change never resets the camera.
 */
function CharacterStage({ character, view }) {
  const { t: ui } = useI18n();
  const [zoom, setZoom] = useState(1.35);
  // The camera can MOVE now, not just zoom: dragging the stage pans the view
  // (the iso room's own grammar). Double-click brings the camera home.
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  // Wheel zoom must preventDefault (the drawer would scroll), so it can't be
  // a React onWheel prop — React registers those passively. Same pattern as
  // the room's camera.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      setZoom((z) => Math.min(2.8, Math.max(0.8, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12))));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);
  // Zoom scales the window, anchored a little above the figure's middle so
  // zooming in walks up toward the face rather than the floor.
  const w = 46 / zoom;
  const h = 112 / zoom;
  // The figure spans roughly y −57…+14 (it draws 9.6px below the origin), so
  // its centre is ≈ −23 — the camera opens ON the body instead of a head
  // pinned to the frame's bottom half (owner: "when we first open it, it's
  // centered").
  const cy = -23 - (zoom - 1) * 10;
  return (
    <svg
      ref={svgRef}
      viewBox={`${-w / 2 + pan.x} ${cy - h / 2 + pan.y} ${w} ${h}`}
      className={`h-44 w-full ${dragRef.current ? "cursor-grabbing" : "cursor-grab"}`}
      style={{ touchAction: "none" }}
      role="img"
      aria-label={ui("profile.stage", { view: ui(`profile.${view === "back" ? "Back" : view === "seated" ? "Seated" : "Front"}`) })}
      onPointerDown={(e) => {
        dragRef.current = {
          x: e.clientX,
          y: e.clientY,
          px: pan.x,
          py: pan.y,
        };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d) return;
        // Pointer pixels → viewBox units, so the scene sticks to the cursor
        // at every zoom. Clamped so the figure can't be lost.
        const rect = svgRef.current?.getBoundingClientRect();
        const k = rect ? w / rect.width : 0.15;
        setPan({
          x: Math.max(-26, Math.min(26, d.px - (e.clientX - d.x) * k)),
          y: Math.max(-58, Math.min(58, d.py - (e.clientY - d.y) * k)),
        });
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onDoubleClick={() => {
        setPan({ x: 0, y: 0 });
        setZoom(1.35);
      }}
    >
      {/* The figure draws 9.6px below the origin (project(0.4,0.4)), so the
          shadow belongs under the FEET at ~y12, not at the origin where it
          floated at shin height. */}
      <ellipse cx="0" cy={view === "seated" && character.seatPose === "crossed" ? 4 : 12}
        rx="15" ry="2.5" fill="#000" opacity="0.18" />
      <g transform={view === "seated" ? "translate(0,-22)" : undefined}>
        <Resident character={character} facing={view === "back" ? "back" : "front"}
          seated={view === "seated"} seatH={view === "seated" ? 22 : 0} />
      </g>
    </svg>
  );
}

export default memo(CharacterStage);
