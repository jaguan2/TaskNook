// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import HudTasks from "./HudTasks";
import { toISO } from "../lib/dates";

const mockStore = vi.hoisted(() => ({
  orderedTasks: [],
  toggleTask: vi.fn(),
  addTask: vi.fn(),
  removeTask: vi.fn(),
  reorderTasks: vi.fn(),
  activeTaskId: null,
  setActiveTaskId: vi.fn(),
  taskGroups: [],
  addTaskGroup: vi.fn(),
  removeTaskGroup: vi.fn(),
  renameTaskGroup: vi.fn(async () => true),
  toggleRoutine: vi.fn(),
  editTask: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock("../store", () => ({
  useTaskStore: () => mockStore,
  useSystemStore: () => mockStore,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mockStore.orderedTasks = [];
  mockStore.taskGroups = [];
});

const task = {
  id: 7,
  name: "Plan the garden",
  duration: 25,
  priority: "medium",
  scheduledDate: "2026-08-28",
  dueDate: null,
  notes: "",
  completed: false,
  routine: false,
  group: null,
};

describe("task detail editing", () => {
  it("does not style a task due today as overdue", () => {
    const today = toISO(new Date());
    mockStore.orderedTasks = [{ ...task, dueDate: today }];
    render(<HudTasks onOpenTasks={() => {}} />);

    const badge = screen.getByTitle(`Due ${today}`);
    expect(badge.className).not.toContain("text-danger");
  });

  it("shows a planned date directly on the task row", () => {
    mockStore.orderedTasks = [task];
    render(<HudTasks onOpenTasks={() => {}} />);
    expect(screen.getByTitle("Planned for 2026-08-28").textContent).toContain("08-28");
  });

  it("edits estimate, priority, and scheduled date after creation", () => {
    mockStore.orderedTasks = [task];
    render(<HudTasks onOpenTasks={() => {}} />);
    fireEvent.click(screen.getByLabelText("Edit task details"));

    const estimate = screen.getByLabelText("Estimated minutes");
    fireEvent.change(estimate, { target: { value: "50" } });
    fireEvent.blur(estimate);
    fireEvent.change(screen.getByLabelText("Task priority"), { target: { value: "high" } });
    fireEvent.change(screen.getByLabelText("Scheduled date"), {
      target: { value: "2026-08-30" },
    });

    expect(mockStore.editTask).toHaveBeenCalledWith(7, { duration: 50 });
    expect(mockStore.editTask).toHaveBeenCalledWith(7, { priority: "high" });
    expect(mockStore.editTask).toHaveBeenCalledWith(7, { scheduledDate: "2026-08-30" });
  });
});

describe("task groups", () => {
  it('expands group creation from the same button and Escape cancels without saving', () => {
    render(<HudTasks onOpenTasks={() => {}} />);
    const group = screen.getByRole('button', { name: 'New group' });
    fireEvent.click(group);
    const input = screen.getByPlaceholderText('Group name');
    expect(screen.getByRole('button', { name: 'New group' })).toBe(group);
    fireEvent.change(input, { target: { value: 'Do not save' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(document.activeElement).toBe(group);
    expect(screen.queryByPlaceholderText('Group name')).toBeNull();
    expect(mockStore.addTaskGroup).not.toHaveBeenCalled();
  });
  it("renames a group in place", async () => {
    mockStore.taskGroups = ["Work"];
    mockStore.orderedTasks = [{ ...task, group: "Work" }];
    render(<HudTasks onOpenTasks={() => {}} />);

    fireEvent.click(screen.getByLabelText("Rename Work group"));
    const input = screen.getByLabelText("Task group name");
    fireEvent.change(input, { target: { value: "Deep work" } });
    fireEvent.blur(input);

    expect(mockStore.renameTaskGroup).toHaveBeenCalledWith("Work", "Deep work");
  });
});

describe("scene to-do list", () => {
  it("keeps archived tasks out of the scene list and its count", () => {
    mockStore.orderedTasks = [{ ...task, name: "Filed away", completed: true, archived: true, scheduledDate: null }];
    render(<HudTasks onOpenTasks={() => {}} />);
    expect(screen.queryByText("Filed away")).toBeNull();
    expect(screen.getByText("(0/0)")).toBeTruthy();
  });

  it("does not show tasks planned for a future day", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    mockStore.orderedTasks = [{ ...task, name: "Future task", scheduledDate: toISO(tomorrow) }];
    render(<HudTasks onOpenTasks={() => {}} />);
    expect(screen.queryByText("Future task")).toBeNull();
  });

  it("asks in a dialog before deleting a task", () => {
    mockStore.orderedTasks = [{ ...task, scheduledDate: null }];
    render(<HudTasks onOpenTasks={() => {}} />);
    fireEvent.click(screen.getByLabelText("Delete task"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByText("Delete"));
    expect(mockStore.removeTask).toHaveBeenCalledWith(7);
  });
});
