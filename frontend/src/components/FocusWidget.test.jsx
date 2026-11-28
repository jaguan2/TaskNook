// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import HudFocusCard from "./HudFocusCard";

const timer = vi.hoisted(() => ({
  remaining: 1500, running: false, focusMinutes: 25, focusPresets: [25],
  pomodoro: { enabled: true, rounds: 4, breakMinutes: 5 }, phase: "focus", round: 1,
  timerMode: "timer", elapsed: 0, nudgeSeconds: 0, focusMinutesLive: 30,
  startTimer: vi.fn(), pauseTimer: vi.fn(), resetTimer: vi.fn(), finishStopwatch: vi.fn(),
  skipBreak: vi.fn(), nudgeTimer: vi.fn(),
}));
vi.mock("../timer", () => ({ useTimer: () => timer }));
vi.mock("../store", () => ({ useTaskStore: () => ({ activeTask: { name: "A thoughtful task with a very long title" }, sessionDays: {}, dailyGoal: 60 }) }));
afterEach(() => { cleanup(); delete window.pywebview; vi.clearAllMocks(); Object.assign(timer, { remaining: 1500, running: false, phase: "focus", timerMode: "timer", elapsed: 0 }); });

it('keeps keyboard focus on the same transport control when starting and pausing', () => {
  const { rerender } = render(<HudFocusCard />);
  const start = screen.getByRole('button', { name: 'Start focusing' });
  start.focus();
  fireEvent.click(start);
  expect(timer.startTimer).toHaveBeenCalledOnce();
  timer.running = true;
  rerender(<HudFocusCard />);
  expect(screen.getByRole('button', { name: 'Pause' })).toBe(start);
  expect(document.activeElement).toBe(start);
  fireEvent.click(start);
  expect(timer.pauseTimer).toHaveBeenCalledOnce();
});

it('expands timer settings in place and keeps their controls when closed', () => {
  render(<HudFocusCard />);
  const options = screen.getByRole('button', { name: 'Timer options' });
  expect(screen.queryByRole('button', { name: 'Stopwatch' })).toBeNull();
  fireEvent.click(options);
  const stopwatch = screen.getByRole('button', { name: 'Stopwatch' });
  fireEvent.click(options);
  expect(screen.queryByRole('button', { name: 'Stopwatch' })).toBeNull();
  fireEvent.click(options);
  expect(screen.getByRole('button', { name: 'Stopwatch' })).toBe(stopwatch);
});

it("uses the existing timer actions and provides its own way back to the room", () => {
  const expand = vi.fn();
  render(<HudFocusCard compact onExpand={expand} />);
  expect(screen.getByRole("timer").textContent).toBe("25:00");
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  expect(timer.startTimer).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "+1 min" }));
  expect(timer.nudgeTimer).toHaveBeenCalledWith(60);
  fireEvent.click(screen.getByRole("button", { name: "Exit Widget Mode" }));
  expect(expand).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "Timer options" })).toBeNull();
});

it("keeps the two-tap reset protection for a running block", () => {
  timer.running = true;
  timer.remaining = 1200;
  render(<HudFocusCard compact />);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  expect(timer.pauseTimer).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Reset session" }));
  expect(timer.resetTimer).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm reset" }));
  expect(timer.resetTimer).toHaveBeenCalledOnce();
});

it("offers break controls without displaying the active task", () => {
  timer.phase = "break";
  timer.remaining = 300;
  render(<HudFocusCard compact />);
  expect(screen.getByText("Take a breath")).toBeTruthy();
  expect(screen.queryByText(/A thoughtful task/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Skip break" }));
  expect(timer.skipBreak).toHaveBeenCalledOnce();
});

it("shows long stopwatch times and logs through the existing finish action", () => {
  timer.timerMode = "stopwatch";
  timer.elapsed = 3661;
  render(<HudFocusCard compact />);
  expect(screen.getByRole("timer").textContent).toBe("1:01:01");
  expect(screen.getByRole("img", { name: "50% of daily goal" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Finish and log the tracked time" }));
  expect(timer.finishStopwatch).toHaveBeenCalledOnce();
});

it("makes the native header draggable when the bridge arrives, keeping controls outside it", () => {
  const { container } = render(<HudFocusCard compact />);
  expect(container.querySelector(".pywebview-drag-region")).toBeNull();
  window.pywebview = { api: { set_widget_mode: vi.fn() } };
  fireEvent(window, new Event("pywebviewready"));
  const handle = container.querySelector(".pywebview-drag-region");
  expect(handle.textContent).toBe("Focus");
  expect(handle.contains(screen.getByRole("button", { name: "Exit Widget Mode" }))).toBe(false);
  expect(handle.querySelector("button")).toBeNull();
});

it("plays the timer intro only on boot, keeping the HUD immediately visible after widget exit", () => {
  const { container, rerender } = render(<HudFocusCard />);
  expect(container.querySelector(".intro-chrome")).toBeTruthy();
  rerender(<HudFocusCard compact />);
  expect(screen.getByRole("timer")).toBeTruthy();
  rerender(<HudFocusCard />);
  expect(container.querySelector(".intro-chrome")).toBeNull();
  expect(screen.getByRole("button", { name: "Start focusing" })).toBeTruthy();
});
