import { useI18n } from "../i18n/I18nProvider";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatClock } from "../lib/time";
import { motion, useDragControls, useMotionValue } from "framer-motion";
import { Check, ChevronLeft, Flame, Hourglass, Pause, Play, Settings2, Target, Timer } from "lucide-react";
import { useTaskStore } from "../store";
import { useTimer } from "../timer";
import { focusStreak, localTodayISO } from "../lib/stats";
import { useArmed } from "../hooks/useArmed";
import { shouldDismissAtEdge } from "../lib/widgetDrag";
import FocusWidget from "./FocusWidget";
import StateIcon from './StateIcon';
import Expandable from './Expandable';
import { useSelectionFeedback } from '../hooks/useSelectionFeedback';

const BREAK_PRESETS = [3, 5, 10];
const ROUND_PRESETS = [2, 3, 4, 6];

// Padded minutes: the countdown's digits shouldn't shift as it crosses ten
// minutes. Shared with the music bar (which doesn't pad) via lib/time.js.
const fmt = (seconds) => formatClock(seconds, { padMinutes: true });

// The top-left focus HUD, Virtual Cottage-style: a SMALL transport card —
// round pips, the time, a thin progress bar, and ✕ ▶/⏸ ✓ — with everything
// else (mode, presets, pomodoro plan) tucked behind the ⚙ expander. The task
// name appears centred above only when there IS one; no idle filler text.
export default function HudFocusCard({ compact = false, onEdgeDismiss, onExpand }) {
  const { t: ui } = useI18n();
  // This card IS the clock, so it's the one component that should re-render
  // every second — it reads the full timer context on purpose.
  const {
    remaining,
    running,
    startTimer,
    pauseTimer,
    resetTimer,
    focusMinutes,
    setFocus,
    focusPresets,
    chimeVolume,
    setChimeVolume,
    pomodoro,
    setPomodoro,
    phase,
    round,
    timerMode,
    setTimerMode,
    elapsed,
    finishStopwatch,
    skipBreak,
    nudgeSeconds,
    nudgeTimer,
    focusMinutesLive,
  } = useTimer();
  const { activeTask, sessionDays, dailyGoal } = useTaskStore();
  const [expanded, setExpanded] = useState(false);
  const optionsId = useId();
  const transportRef = useSelectionFeedback(running);
  const dragControls = useDragControls();
  const cardRef = useRef(null);
  // Returning from the widget creates the HUD's DOM again. Its boot-only
  // animation must not hide a running timer during that return.
  const skipIntro = useRef(compact);
  // The card remains mounted when Settings hides it, so an edge dismissal
  // must also reset its retained motion values. Otherwise restoring "Session
  // & timer" would reveal it at the same unreachable off-screen position.
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);

  // The full options drawer is intentionally absent from the small native
  // shell: it cannot fit without turning the widget back into an app window.
  // Returning to the cottage restores the control in its collapsed state.
  useEffect(() => {
    if (!compact) return;
    skipIntro.current = true;
    setExpanded(false);
    // A card dragged around the full cottage keeps motion values even while
    // mounted. The small window has no room for that old offset, so centre it.
    dragX.set(0);
    dragY.set(0);
  }, [compact, dragX, dragY]);

  // ✕ discards the block (nothing is logged), so once there's real progress
  // on the clock it arms first — the app-wide two-tap rhythm (hooks/useArmed).
  const [armedId, arm] = useArmed();
  const confirmReset = armedId === "reset";

  const today = localTodayISO();
  // Memoised: this card re-renders every second (it shows the clock), and the
  // spread cloned the whole sessionDays map — 300+ keys after a year of use —
  // and re-walked the streak each time, for a value that can only change when
  // today's minutes tick over or the goal is edited.
  const streak = useMemo(
    () => focusStreak({ ...sessionDays, [today]: focusMinutesLive }, dailyGoal, today),
    [sessionDays, focusMinutesLive, dailyGoal, today]
  );
  const goalMet = focusMinutesLive >= dailyGoal;

  const stopwatch = timerMode === "stopwatch";
  const inBreak = !stopwatch && phase === "break";
  // ±nudges stretch/shrink the block, so the bar's total moves with them.
  const total =
    (inBreak ? pomodoro.breakMinutes : focusMinutes) * 60 + (inBreak ? 0 : nudgeSeconds);
  const progress = stopwatch ? (elapsed % 60) / 60 : total > 0 ? 1 - remaining / total : 0;
  const barColor = inBreak ? "#7faf8f" : stopwatch ? "#6fb8cf" : "#ffe9b0";

  const heading = inBreak ? ui("timer.breakTime") : activeTask?.name;

  const hasProgress = stopwatch ? elapsed > 0 : running || remaining < total;
  const requestReset = () => {
    if (hasProgress) arm("reset", resetTimer);
    else resetTimer();
  };

  if (compact) return <FocusWidget
    clock={fmt(stopwatch ? elapsed : remaining)} running={running} inBreak={inBreak}
    stopwatch={stopwatch} task={activeTask?.name}
    progress={stopwatch ? (dailyGoal > 0 ? focusMinutesLive / dailyGoal : 0) : progress}
    round={round} rounds={!stopwatch && pomodoro.enabled ? pomodoro.rounds : 0}
    today={focusMinutesLive} goal={dailyGoal} confirmReset={confirmReset}
    canFinish={stopwatch ? elapsed > 0 : remaining < total}
    onToggle={running ? pauseTimer : startTimer} onReset={requestReset}
    onFinish={finishStopwatch} onSkip={skipBreak} onNudge={() => nudgeTimer(60)} onExpand={onExpand}
  />;

  return (
    // z-30: when the ⚙ options are expanded on a short window the panel may
    // reach the dock's territory — it should overlay it like a dropdown, not
    // slide underneath.
    <div
      className={`${skipIntro.current ? "" : "intro-chrome "}focus-hud pointer-events-none absolute z-30`}
    >
      <motion.div
        ref={cardRef}
        drag
        dragListener={false}
        dragControls={dragControls}
        dragMomentum={false}
        dragElastic={0}
        style={{ x: dragX, y: dragY }}
        onDragEnd={() => {
          if (!shouldDismissAtEdge(cardRef.current?.getBoundingClientRect())) return;
          dragX.set(0);
          dragY.set(0);
          onEdgeDismiss?.();
        }}
        className="pointer-events-auto flex w-[13.5rem] flex-col items-center"
      >
        {heading && (
          <h1 className="font-display mb-1.5 max-w-full truncate text-center text-xl font-bold tracking-wide text-cream drop-shadow">
            {heading}
          </h1>
        )}

        <div className="focus-card-surface glass relative w-full rounded-2xl px-4 pb-3 pt-2 shadow-soft">
          <div
            onPointerDown={(e) => dragControls.start(e)}
            title={ui("timer.drag")}
            className="mx-auto mb-1 h-1.5 w-10 cursor-grab rounded-full bg-white/20 active:cursor-grabbing"
          />

          {/* pomodoro round pips */}
          {!stopwatch && pomodoro.enabled && (
            <div className="mb-1 flex justify-center gap-1.5">
              {Array.from({ length: pomodoro.rounds }, (_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i + 1 < round
                      ? "w-4 bg-sage"
                      : i + 1 === round
                      ? `w-6 ${inBreak ? "bg-sage/60" : "bg-glow"}`
                      : "w-4 bg-white/15"
                  }`}
                />
              ))}
            </div>
          )}

          <div className="flex items-center justify-center gap-1.5">
            {!stopwatch && !inBreak && (
              <button
                onClick={() => nudgeTimer(-60)}
                title={ui("timer.less")}
                className="pill px-1.5 py-0.5 text-[10px] font-semibold text-petal/50 hover:bg-white/10 hover:text-cream"
              >
                −1:00
              </button>
            )}
            <p className="text-center text-[26px] font-bold leading-8 tabular-nums text-cream">
              {fmt(stopwatch ? elapsed : remaining)}
            </p>
            {inBreak && (
              <button
                onClick={skipBreak}
                title={ui("timer.skipTitle")}
                className="pill px-1.5 py-0.5 text-[10px] font-semibold text-petal/50 hover:bg-white/10 hover:text-cream"
              >
                {ui("timer.skip")}
              </button>
            )}
            {!stopwatch && !inBreak && (
              <button
                onClick={() => nudgeTimer(60)}
                title={ui("timer.more")}
                className="pill px-1.5 py-0.5 text-[10px] font-semibold text-petal/50 hover:bg-white/10 hover:text-cream"
              >
                +1:00
              </button>
            )}
          </div>

          {/* thin progress bar (sweeps once per minute in stopwatch mode) */}
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(0, Math.min(1, progress)) * 100}%`,
                backgroundColor: barColor,
                transition: "width 1s linear",
              }}
            />
          </div>

          {/* transport row */}
          <div className="mt-2 flex items-center justify-center gap-1.5">
            <button
              onClick={requestReset}
              title={ui("timer.reset")}
              aria-label={ui("timer.reset")}
              className={`pill grid h-8 place-items-center transition ${
                confirmReset
                  ? "px-2 text-[10px] font-bold text-danger hover:bg-white/10"
                  : "w-8 text-sm text-petal/70 hover:bg-white/10 hover:text-cream"
              }`}
            >
              {confirmReset ? ui("common.sure") : "✕"}
            </button>
            <button ref={transportRef}
              onClick={running ? pauseTimer : startTimer}
              title={running ? ui('timer.pause') : stopwatch ? ui('timer.startTracking') : ui('timer.startFocus')}
              aria-label={running ? ui('timer.pause') : stopwatch ? ui('timer.startTracking') : ui('timer.startFocus')}
              className={`pill grid h-9 w-12 place-items-center text-plum shadow-soft ${running ? 'bg-blush hover:bg-rose' : 'bg-glow hover:bg-amber'}`}>
              <StateIcon active={running} off={Play} on={Pause} />
            </button>
            {stopwatch && (
              <button
                onClick={finishStopwatch}
                disabled={elapsed === 0}
                title={ui("timer.finishLog")}
                aria-label={ui("timer.finishLog")}
                className="pill grid h-8 w-8 place-items-center bg-sage/80 text-plum hover:bg-sage disabled:opacity-40"
              >
                <Check size={15} />
              </button>
            )}
            <button
              onClick={() => setExpanded((e) => !e)}
              title={ui("timer.options")}
              aria-label={ui("timer.options")}
              aria-expanded={expanded}
              aria-controls={optionsId}
              className={`pill grid h-8 w-8 place-items-center transition ${
                expanded ? "bg-white/15 text-cream" : "text-petal/70 hover:bg-white/10 hover:text-cream"
              }`}
            >
              <StateIcon active={expanded} off={Settings2} on={ChevronLeft} size={15} />
            </button>
          </div>

          {/* options, tucked away by default */}
          <Expandable open={expanded} id={optionsId}>
            <div className="focus-options mt-3 flex flex-col gap-1.5 border-t border-white/10 pt-3">
              <div className="flex flex-wrap justify-center gap-1">
                {[
                  { key: "timer", Icon: Hourglass },
                  { key: "stopwatch", Icon: Timer },
                ].map((m) => (
                  <button
                    key={m.key}
                    onClick={() => setTimerMode(m.key)}
                    disabled={running}
                    className={`pill flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-semibold transition disabled:opacity-50 ${
                      timerMode === m.key
                        ? "bg-glow text-plum"
                        : "bg-white/10 text-petal hover:bg-white/20"
                    }`}
                  >
                    <m.Icon size={10} /> {ui(`timer.${m.key}`)}
                  </button>
                ))}
              </div>

              {!stopwatch && (
                <>
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {/* Disabled while running, matching the mode toggle above.
                        `setFocus` refuses anyway — this is so the control doesn't
                        LOOK live: a pill that highlights on tap and changes
                        nothing is worse than one that's plainly unavailable. */}
                    {focusPresets.map((m) => (
                      <button
                        key={m}
                        onClick={() => setFocus(m)}
                        disabled={running}
                        title={running ? ui("timer.lengthHelp") : undefined}
                        className={`pill px-2 py-0.5 text-[11px] font-semibold transition ${
                          focusMinutes === m
                            ? "bg-glow text-plum"
                            : "bg-white/10 text-petal hover:bg-white/20"
                        } ${running ? "cursor-not-allowed opacity-40" : ""}`}
                      >
                        {ui("units.shortMinutes", { count: m })}
                      </button>
                    ))}
                  </div>
                  <label className="flex w-full min-w-0 items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-petal/50">
                    {ui("timer.chime")}
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={chimeVolume}
                      onChange={(e) => setChimeVolume(Number(e.target.value))}
                      aria-label={ui("timer.chimeVolume")}
                      className="w-0 min-w-0 flex-1 accent-glow"
                    />
                    <span className="w-7 shrink-0 text-right normal-case tabular-nums">
                      {chimeVolume === 0 ? ui("timer.off") : `${Math.round(chimeVolume * 100)}%`}
                    </span>
                  </label>
                  <button
                    onClick={() => setPomodoro({ enabled: !pomodoro.enabled })}
                    className={`pill mx-auto px-3 py-1 text-[11px] font-semibold transition ${
                      pomodoro.enabled
                        ? "bg-rose/80 text-plum"
                        : "bg-white/10 text-petal hover:bg-white/20"
                    }`}
                  >
                    🍅 Pomodoro {pomodoro.enabled ? ui("timer.on") : ui("timer.off")}
                  </button>
                  {pomodoro.enabled && (
                    <>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-petal/50">
                          {ui("timer.break")}
                        </span>
                        {BREAK_PRESETS.map((m) => (
                          <button
                            key={m}
                            onClick={() => setPomodoro({ breakMinutes: m })}
                            className={`pill px-2 py-0.5 text-[11px] font-semibold transition ${
                              pomodoro.breakMinutes === m
                                ? "bg-sage text-plum"
                                : "bg-white/10 text-petal hover:bg-white/20"
                            }`}
                          >
                            {ui("units.shortMinutes", { count: m })}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-petal/50">
                          {ui("timer.rounds")}
                        </span>
                        {ROUND_PRESETS.map((n) => (
                          <button
                            key={n}
                            onClick={() => setPomodoro({ rounds: n })}
                            className={`pill px-2 py-0.5 text-[11px] font-semibold transition ${
                              pomodoro.rounds === n
                                ? "bg-rose text-plum"
                                : "bg-white/10 text-petal hover:bg-white/20"
                            }`}
                          >
                            ×{n}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
              {stopwatch && (
                <p className="text-center text-[10px] text-petal/60">
                  {ui("timer.stopwatchHelp")}
                </p>
              )}
            </div>
          </Expandable>
        </div>

        {/* Daily goal + streak: chromeless, straight on the backdrop (VC2
            keeps this on the main screen, not buried in a stats dialog). */}
        <p
          title={ui("timer.goalHelp")}
          className={`mt-1.5 flex items-center justify-center gap-1 text-center text-[11px] font-semibold drop-shadow ${
            goalMet ? "text-sage" : "text-petal/60"
          }`}
        >
          <Target size={11} className="shrink-0" />
          {focusMinutesLive}/{ui("units.shortMinutes", { count: dailyGoal })}{goalMet ? " ✓" : ""}
          {streak > 0 && (
            <span className="ml-1 flex items-center gap-0.5">
              <Flame size={11} className="shrink-0 text-amber" />
              {ui("units.shortDays", { count: streak })}
            </span>
          )}
        </p>
      </motion.div>
    </div>
  );
}
