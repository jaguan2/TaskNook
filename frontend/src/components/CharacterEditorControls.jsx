import { useI18n } from '../i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';
import { Resident } from './character';
import { HairBehind, HairFront, HairLength } from './character/hair';
import { Hat } from './character/hats';
import { Glasses } from './character/glasses';
import { EyePair } from './character/body';
import { hatOf } from '../lib/profile';

/**
 * One hairstyle, worn — a head rendered with the style's real layers in the
 * user's own hair colour and skin. The icon IS the artwork, so it can never
 * drift from what the room draws.
 */
export function HairIcon({ style, hairColor, skin, eyeX, eyeY, eyeColor }) {
  return (
    <svg viewBox="-15 -14 30 38" className="h-12 w-full" aria-hidden="true">
      <HairLength style={style} headY={0} color={hairColor} />
      <HairBehind style={style} headY={0} color={hairColor} />
      <circle cx="0" cy="0" r="7.3" fill={skin} />
      <HairFront style={style} headY={0} color={hairColor} />
      <EyePair headY={0} eyeX={eyeX} eyeY={eyeY} eyeColor={eyeColor} />
    </svg>
  );
}

/** A hat worn over the CURRENT hair — crown replaced, length surviving. */
export function HatIcon({ hat, hair, hairColor, skin, eyeX, eyeY, eyeColor }) {
  const worn = hat !== "none" && hatOf(hat).coversHair !== false;
  return (
    <svg viewBox="-15 -16 30 32" className="h-12 w-full" aria-hidden="true">
      <HairLength style={hair} headY={0} color={hairColor} />
      {!worn && <HairBehind style={hair} headY={0} color={hairColor} />}
      <circle cx="0" cy="0" r="7.3" fill={skin} />
      {!worn && <HairFront style={hair} headY={0} color={hairColor} />}
      <Hat kind={hat} headY={0} />
      <EyePair headY={0} eyeX={eyeX} eyeY={eyeY} eyeColor={eyeColor} />
    </svg>
  );
}

/** A top worn by YOUR body — the torso close-up, coatless so the top shows. */
export function GarmentIcon({ character, garment }) {
  return (
    <svg viewBox="-18 -50 36 34" className="h-12 w-full" aria-hidden="true">
      <Resident character={{ ...character, garment, coat: "none" }} />
    </svg>
  );
}

/** A coat over your CURRENT top — what layering actually looks like. */
export function CoatIcon({ character, coat }) {
  return (
    <svg viewBox="-18 -50 36 34" className="h-12 w-full" aria-hidden="true">
      <Resident character={{ ...character, coat }} />
    </svg>
  );
}

/** A bottom on your own legs — the lower-half close-up. */
export function PantsIcon({ character, pants }) {
  return (
    <svg viewBox="-16 -34 32 40" className="h-12 w-full" aria-hidden="true">
      <Resident character={{ ...character, pants }} />
    </svg>
  );
}

/** A scarf at your own neck — chin-to-chest close-up, in its colour. */
export function ScarfIcon({ character, scarf }) {
  return (
    <svg viewBox="-16 -52 32 28" className="h-12 w-full" aria-hidden="true">
      <Resident character={{ ...character, scarf }} />
    </svg>
  );
}

/** Glasses on your own face — the head close-up, frames over the real eyes. */
export function GlassesIcon({ glasses, hair, hairColor, skin, eyeX, eyeY, eyeColor }) {
  return (
    <svg viewBox="-15 -14 30 30" className="h-12 w-full" aria-hidden="true">
      <HairLength style={hair} headY={0} color={hairColor} />
      <HairBehind style={hair} headY={0} color={hairColor} />
      <circle cx="0" cy="0" r="7.3" fill={skin} />
      <HairFront style={hair} headY={0} color={hairColor} />
      <EyePair headY={0} eyeX={eyeX} eyeY={eyeY} eyeColor={eyeColor} />
      <Glasses kind={glasses} headY={0} eyeX={eyeX} eyeY={eyeY} />
    </svg>
  );
}

/** A pair of shoes on your own feet — ankles down. */
export function ShoesIcon({ character, shoes }) {
  return (
    <svg viewBox="-15 -1 30 15" className="h-12 w-full" aria-hidden="true">
      <Resident character={{ ...character, shoes }} />
    </svg>
  );
}

export function IconGrid({ label, options, value, onPick, renderIcon, swatchesFor, swatchValue, onSwatch }) {
  const { t: ui } = useI18n();
  // A real GRID, not a wrap of fixed-width chips: the cells share the row's
  // full width, so the drawer's space is spent on bigger icons instead of a
  // ragged right margin (owner: "utilize the blank space a little more").
  //
  // Colour lives IN the item now: tapping a tile selects it AND pops a
  // SMALL DIALOG of its colours at that tile (owner, twice: "popup the
  // options after someone clicks on an item", then "just make a small
  // dialog" — the first cut was a full-width strip, which read as a panel
  // section rather than a popup). `swatchesFor(key)` returns the palette
  // for a tile, or null for tiles with nothing to colour (a bare head,
  // "no coat"). The dialog anchors at the tile's centre, clamped so it
  // never leaves the drawer, and dismisses on any tap OUTSIDE it — no ✕
  // (owner: "people should just know to click out of it"; the ✕ also ate a
  // corner and skewed the padding).
  const [pop, setPop] = useState(null);
  const popRef = useRef(null);
  useEffect(() => {
    if (!pop) return undefined;
    const dismiss = (e) => {
      if (!popRef.current?.contains(e.target)) setPop(null);
    };
    // Escape closes the DIALOG, not the drawer under it — capture +
    // stopPropagation ahead of App's own Escape handler, the same grammar
    // as the clock cluster's weather popover.
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setPop(null);
    };
    // pointerdown, so tapping ANOTHER tile closes this dialog first and
    // that tile's own click then opens its colours — one dialog at a time.
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [pop]);
  const swatches = pop ? swatchesFor?.(value) : null;
  return (
    <div className="relative">
      <div className="grid w-full grid-cols-5 gap-1.5" role="group" aria-label={ui(`profile.${label}`, undefined, label)}>
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={(e) => {
              onPick(o.key);
              const el = e.currentTarget;
              const wrap = el.offsetParent;
              const mid = el.offsetLeft + el.offsetWidth / 2;
              setPop(
                swatchesFor?.(o.key)
                  ? {
                      top: el.offsetTop + el.offsetHeight,
                      left: wrap
                        ? Math.min(Math.max(mid, 88), Math.max(88, wrap.clientWidth - 88))
                        : mid,
                    }
                  : null
              );
            }}
            title={o.label}
            aria-label={o.label}
            aria-pressed={value === o.key}
            className={`flex flex-col items-center rounded-xl px-0.5 pb-1 pt-0.5 transition ${
              value === o.key
                ? "bg-glow/20 ring-1 ring-glow"
                : "bg-white/5 hover:bg-white/10"
            }`}
          >
            {renderIcon(o.key)}
            <span className="w-full truncate text-center text-[10px] leading-tight text-petal/70">
              {o.label}
            </span>
          </button>
        ))}
      </div>
      {swatches && (
        <div
          ref={popRef}
          className="absolute z-20 w-max max-w-[10.5rem] -translate-x-1/2 rounded-xl border border-white/10 bg-plum/95 p-2.5 shadow-xl backdrop-blur-md"
          style={{ top: pop.top + 4, left: pop.left }}
        >
          {/* Picking a colour is the dialog's whole job, so the pick also
              DISMISSES it (owner, 2026-08-19: it used to sit there until
              you clicked away). The tile still reopens it any time. */}
          <Swatches
            label={ui("profile.colorFor", { label: ui(`profile.${label}`, undefined, label) })}
            options={swatches}
            value={swatchValue}
            onPick={(hex) => {
              onSwatch(hex);
              setPop(null);
            }}
          />
        </div>
      )}
    </div>
  );
}

export function Field({ label, children }) {
  const { t: ui } = useI18n();
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-petal/50">
        {ui(`profile.${label}`, undefined, label)}
      </span>
      {children}
    </label>
  );
}

export function Swatches({ options, value, onPick, label }) {
  const { t: ui } = useI18n();
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={ui(`profile.${label}`, undefined, label)}>
      {options.map((o) => {
        const active = value.toLowerCase() === o.hex.toLowerCase();
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onPick(o.hex)}
            aria-label={o.key}
            aria-pressed={active}
            title={o.key}
            style={{ background: o.hex }}
            className={`h-7 w-7 rounded-full border-2 transition ${
              active ? "border-glow scale-110" : "border-white/20 hover:border-white/50"
            }`}
          />
        );
      })}
    </div>
  );
}

export function BodySlider({
  label,
  range,
  step,
  value,
  onDraft,
  onCommit,
  ariaPrefix = "Body",
  labels = ["Smaller", "Middle", "Larger"],
  neutralValue = (range[0] + range[1]) / 2,
}) {
  const { t: ui, language } = useI18n();
  const size = value < neutralValue - Number(step) / 2
    ? labels[0]
    : value > neutralValue + Number(step) / 2
      ? labels[2]
      : labels[1];
  return (
    <label className="grid grid-cols-[4.25rem_1fr_3rem] items-center gap-2 text-xs text-petal/70">
      <span className="shrink-0">{ui(`profile.${label}`, undefined, label)}</span>
      <input
        type="range"
        min={range[0]}
        max={range[1]}
        step={step}
        value={value}
        aria-label={language === "en" ? `${ariaPrefix} ${label.toLowerCase()}` : `${ui(`profile.${ariaPrefix}`)} ${ui(`profile.${label}`)}`}
        onChange={(e) => onDraft(Number(e.target.value))}
        onPointerUp={onCommit}
        onBlur={onCommit}
        className="h-1 flex-1 accent-glow"
      />
      <span className="text-right text-[10px] text-petal/45">{ui(`profile.${size}`, undefined, size)}</span>
    </label>
  );
}
