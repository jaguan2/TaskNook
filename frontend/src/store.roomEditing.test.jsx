// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { StoreProvider, useStore } from "./store";
import { api } from "./services/api";
import { readStored, removeStored, writeJSON } from "./services/storage";
import { localTodayISO } from "./lib/stats";

vi.mock("./services/api", () => ({
  getToken: () => "test-token", setToken: vi.fn(), setReauthorizer: vi.fn(),
  api: Object.fromEntries([
    "me", "listTasks", "stats", "listFriends", "sessionDays", "listEvents", "listChats",
    "getRoom", "saveRoom", "listRoomDesigns", "createRoomDesign", "updateRoomDesign", "deleteRoomDesign", "getProfile", "saveProfile", "updateTask", "createTask", "deleteTask", "archiveTask", "reorderTasks", "renameTaskGroup", "createEvent", "deleteEvent", "addFriend", "removeFriend", "sendMessage", "openChat", "deleteChat", "friendRoom",
  ].map((name) => [name, vi.fn()])),
}));

let store;
function Reader() {
  store = useStore();
  return null;
}
const original = { id: 1, name: "Write notes", completed: false, completedAt: null };
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  removeStored("tasknook.room.dirty");
  removeStored("tasknook.character");
  removeStored("tasknook.character.dirty");
  removeStored("tasknook.progression");
  removeStored("tasknook.taskGroups");
  removeStored("tasknook.backdrop");
  removeStored("tasknook.challenges.enabled");
  writeJSON("tasknook.challenges", { version: 1, day: localTodayISO(), completed: [] });
  api.me.mockResolvedValue({ user: { id: 1, username: "you" } });
  api.listTasks.mockResolvedValue([original]);
  api.stats.mockResolvedValue({ tasksTotal: 1, tasksDone: 0 });
  for (const key of ["listFriends", "listEvents", "listChats"]) api[key].mockResolvedValue([]);
  api.sessionDays.mockResolvedValue({});
  api.listRoomDesigns.mockResolvedValue({ designs: [], limit: 20, nameLimit: 40 });
  api.getRoom.mockResolvedValue({ placements: [] });
  api.saveRoom.mockResolvedValue({});
  api.getProfile.mockResolvedValue({});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
async function boot(expectedTasks = [original]) {
  render(<StoreProvider><Reader /></StoreProvider>);
  await waitFor(() => expect(store.tasks).toEqual(expectedTasks));
}

it('loads a saved design as a cancellable preview and preserves current pets and the prior view', async () => {
  const pet = { id: 'pet', item: 'cat', gx: 4, gy: 4, name: 'Sprout', growth: { ageMs: 123456789, startedAt: null } };
  const originalRoom = { version: 2, w: 8, d: 8, placements: [pet] };
  const saved = { id: 'design-one', name: 'Reading', updatedAt: '2026-11-16T12:00:00Z', snapshot: {
    version: 1, mode: 'iso', layout: { placements: [], iso: { version: 2, w: 3, d: 3, lighting: 'golden', placements: [
      { id: 'seat', item: 'chair', gx: 0, gy: 0 }, { ...pet, gx: 1.5, gy: 2, name: 'Past name', growth: { ageMs: 0, startedAt: null } },
    ] } },
  } };
  api.listRoomDesigns.mockResolvedValue({ designs: [saved], limit: 20, nameLimit: 40 });
  api.getRoom.mockResolvedValue({ placements: [], iso: originalRoom });
  await boot();
  await waitFor(() => expect(store.roomDesigns).toHaveLength(1));
  await waitFor(() => expect(store.isoRoom.w).toBe(8));
  act(() => { store.setIsoPreview(false); });
  expect(readStored('tasknook.isoPreview')).toBe('0');
  api.saveRoom.mockClear();
  act(() => { expect(store.loadRoomDesign('design-one')).toBe(true); });
  expect(store.isoPreview).toBe(true);
  expect(store.roomEditMode).toBe(true);
  expect(store.isoRoom.w).toBe(3);
  expect(store.isoRoom.placements.find(p => p.id === 'pet')).toMatchObject({ name: 'Sprout', gx: 1.5, gy: 2, growth: pet.growth });
  expect(readStored('tasknook.isoPreview')).toBe('0');
  expect(api.saveRoom).not.toHaveBeenCalled();
  act(() => { store.cancelRoomEdit(); });
  expect(store.isoPreview).toBe(false);
  expect(readStored('tasknook.isoPreview')).toBe('0');
  expect(store.isoRoom.placements).toEqual(originalRoom.placements);
  expect(store.roomDesigns[0].snapshot.layout.iso.placements[1].name).toBe('Past name');
  act(() => { store.loadRoomDesign('design-one'); });
  await act(async () => expect(await store.saveRoomEdit()).toBe(true));
  expect(api.saveRoom).toHaveBeenLastCalledWith([], expect.objectContaining({ w: 3, lighting: 'golden' }));
  expect(readStored('tasknook.isoPreview')).toBe('1');
});

it('saves the placed draft to the library separately and refuses a held item', async () => {
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [] } });
  await boot();
  await waitFor(() => expect(store.designsLoading).toBe(false));
  await waitFor(() => expect(store.isoRoom.placements).toEqual([]));
  act(() => { store.addIsoItem('bookshelf'); });
  await act(async () => expect(await store.saveRoomDesign('Unplaced')).toBe(false));
  expect(api.createRoomDesign).not.toHaveBeenCalled();
  act(() => { store.placeIsoItem(); });
  api.createRoomDesign.mockResolvedValue({ designs: [], limit: 20, nameLimit: 40 });
  api.saveRoom.mockClear();
  await act(async () => expect(await store.saveRoomDesign('My shelf')).toBe(true));
  expect(api.createRoomDesign).toHaveBeenCalledWith('My shelf', expect.objectContaining({ version: 1, mode: 'iso' }));
  expect(store.roomEditMode).toBe(true);
  expect(api.saveRoom).not.toHaveBeenCalled();
});

it('places a held group as one undoable edit and cancels the next preview without losing it', async () => {
  const bed = { id: 'bed', item: 'bed', gx: 1, gy: 1, dimensions: { w: 1, d: 2 } };
  const sitter = { id: 'sitter', item: 'resident', gx: 1, gy: 1.5 };
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [bed, sitter] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([bed, sitter]));
  act(() => { store.setRoomEditMode(true); });
  act(() => { store.rotateIsoItem('bed'); });
  act(() => { store.resizeIsoItem('bed', { w: 1.5, d: 2 }); });
  act(() => { store.moveIsoItem('bed', 4, 4); });
  expect(store.pendingIsoItemId).toBe('bed');
  act(() => { expect(store.placeIsoItem()).toBe(true); });
  const placed = store.isoRoom;
  act(() => { store.moveIsoItem('bed', 5, 5); });
  act(() => { store.cancelIsoPlacement(); });
  expect(store.isoRoom).toBe(placed);
  act(() => { store.undoRoomEdit(); });
  expect(store.isoRoom.placements).toEqual([bed, sitter]);
  expect(store.canUndoRoomEdit).toBe(false);
  act(() => { store.redoRoomEdit(); });
  expect(store.isoRoom.placements).toEqual(placed.placements);
  act(() => { store.moveIsoItem('bed', 5, 5); });
  act(() => { store.cancelRoomEdit(); });
  expect(store.isoRoom.placements).toEqual([bed, sitter]);
  expect(store.pendingIsoItemId).toBeNull();
});

it('cancels an unplaced new item and keeps blocked previews out of history', async () => {
  const shelf = { id: 'shelf', item: 'bookshelf', gx: 1, gy: 1, dimensions: { w: 3, d: .5 } };
  const cabinet = { id: 'cabinet', item: 'wardrobe', gx: 1, gy: 2 };
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [shelf, cabinet] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([shelf, cabinet]));
  act(() => { store.setIsoPreview(false); });
  api.saveRoom.mockClear();
  await act(async () => { store.addIsoItem('chair'); expect(await store.saveRoomEdit()).toBe(false); });
  expect(api.saveRoom).not.toHaveBeenCalled();
  expect(store.pendingIsoItemId).toBeTruthy();
  expect(store.isoPreview).toBe(true);
  act(() => { store.cancelIsoPlacement(); });
  expect(store.isoRoom.placements).toEqual([shelf, cabinet]);
  act(() => { store.rotateIsoItem('shelf'); });
  expect(store.isoPlacementError).toContain('overlaps');
  act(() => { expect(store.placeIsoItem()).toBe(false); });
  for (let n = 0; n < 4; n++) act(() => { store.rotateIsoItem('shelf'); });
  expect(store.isoRoom.placements[0].rot).toBe(1);
  act(() => { expect(store.moveIsoItem('cabinet', 5, 2)).toBe(false); });
  act(() => { store.cancelIsoPlacement(); });
  expect(store.canUndoRoomEdit).toBe(false);
  expect(store.isoRoom.placements).toEqual([shelf, cabinet]);
});

it('keeps decoration changes out of storage until Save and restores Cancel', async () => {
  const shelf = { id: 'shelf', item: 'bookshelf', gx: 1, gy: 1, dimensions: { w: 3, d: .5 } };
  const cabinet = { id: 'cabinet', item: 'wardrobe', gx: 1, gy: 2 };
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [shelf, cabinet] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([shelf, cabinet]));
  const mirror = readStored('tasknook.isoRoom');
  api.saveRoom.mockClear();
  act(() => { store.setRoomEditMode(true); });
  act(() => { store.setIsoItemTint('shelf', '#123456'); });
  act(() => { store.rotateIsoItem('shelf'); });
  expect(store.isoRoom.placements[0]).toEqual({ ...shelf, rot: 1, tint: '#123456' });
  expect(store.roomEditConflictIds).toEqual(['shelf', 'cabinet']);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 700)); });
  expect(api.saveRoom).not.toHaveBeenCalled();
  expect(readStored('tasknook.isoRoom')).toBe(mirror);
  const leaving = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(true);
  await act(async () => { expect(await store.saveRoomEdit()).toBe(false); });
  expect(store.toast.message).toMatch(/Place or cancel/);
  act(() => { expect(store.placeIsoItem()).toBe(false); store.cancelIsoPlacement(); });
  act(() => { store.moveIsoItem('cabinet', 5, 2); });
  act(() => { expect(store.placeIsoItem()).toBe(true); });
  act(() => { store.rotateIsoItem('shelf'); });
  act(() => { expect(store.placeIsoItem()).toBe(true); });
  expect(store.roomEditConflictIds).toEqual([]);
  await act(async () => { expect(await store.saveRoomEdit()).toBe(true); });
  expect(store.roomEditMode).toBe(false);
  expect(api.saveRoom).toHaveBeenLastCalledWith([], expect.objectContaining({ placements: [
    { ...shelf, rot: 1, tint: '#123456' }, { ...cabinet, gx: 5 },
  ] }));
  expect(JSON.parse(readStored('tasknook.isoRoom')).placements[0]).toMatchObject({ rot: 1, tint: '#123456' });
  act(() => { store.setRoomEditMode(true); });
  act(() => { store.setIsoItemTint('shelf', '#abcdef'); });
  act(() => { store.cancelRoomEdit(); });
  expect(store.isoRoom.placements[0].tint).toBe('#123456');
  const afterCancel = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(afterCancel);
  expect(afterCancel.defaultPrevented).toBe(false);
});

it('keeps a failed decoration save open for retry and makes the first addition undoable', async () => {
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([]));
  act(() => { store.addIsoItem('bookshelf'); });
  act(() => { expect(store.placeIsoItem()).toBe(true); });
  expect(store.roomEditMode).toBe(true);
  expect(store.canUndoRoomEdit).toBe(true);
  act(() => { store.undoRoomEdit(); });
  expect(store.isoRoom.placements).toEqual([]);
  act(() => { store.redoRoomEdit(); });
  expect(store.isoRoom.placements[0].item).toBe('bookshelf');
  api.saveRoom.mockRejectedValueOnce(new Error('offline'));
  await act(async () => { expect(await store.saveRoomEdit()).toBe(false); });
  expect(store.roomEditMode).toBe(true);
  expect(store.toast.message).toContain('your changes are still in Decorate');
  await act(async () => { expect(await store.saveRoomEdit()).toBe(true); });
  expect(store.roomEditMode).toBe(false);
  expect(store.canUndoRoomEdit).toBe(true);
});

it('preserves newer draft edits during Save and ignores duplicate submissions', async () => {
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([]));
  act(() => { store.addIsoItem('bookshelf'); });
  const id = store.isoRoom.placements[0].id;
  act(() => { expect(store.placeIsoItem()).toBe(true); });
  const pending = deferred();
  api.saveRoom.mockReturnValueOnce(pending.promise);
  api.saveRoom.mockClear();
  let saving;
  act(() => { saving = store.saveRoomEdit(); });
  await waitFor(() => expect(api.saveRoom).toHaveBeenCalledTimes(1));
  await act(async () => { expect(await store.saveRoomEdit()).toBe(false); });
  act(() => { store.setIsoItemTint(id, '#123456'); store.cancelRoomEdit(); });
  expect(store.roomEditMode).toBe(true);
  await act(async () => { pending.resolve({}); await saving; });
  expect(store.roomEditMode).toBe(true);
  expect(store.roomEditDirty).toBe(true);
  expect(store.isoRoom.placements[0].tint).toBe('#123456');
  expect(JSON.parse(readStored('tasknook.isoRoom')).placements[0].tint).toBeUndefined();
  await act(async () => { expect(await store.saveRoomEdit()).toBe(true); });
  expect(api.saveRoom).toHaveBeenCalledTimes(2);
  expect(store.roomEditMode).toBe(false);
  expect(JSON.parse(readStored('tasknook.isoRoom')).placements[0].tint).toBe('#123456');
});

it('leaves an unchanged decoration without starting an autosave', async () => {
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([]));
  api.saveRoom.mockClear();
  act(() => { store.setRoomEditMode(true); });
  await act(async () => { expect(await store.saveRoomEdit()).toBe(true); });
  expect(store.roomEditMode).toBe(false);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 700)); });
  expect(api.saveRoom).not.toHaveBeenCalled();
});

it.each(['cancel', 'save'])('finishes a pre-editor light autosave after an otherwise unchanged %s', async exit => {
  const lamp = { id: 'lamp', item: 'fairylights', gx: 1, gy: 0 };
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [lamp] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([lamp]));
  api.saveRoom.mockClear();
  act(() => { store.toggleIsoItem('lamp'); });
  act(() => { store.setRoomEditMode(true); });
  if (exit === 'cancel') {
    act(() => { store.addIsoItem('bookshelf'); });
    act(() => { store.cancelRoomEdit(); });
  } else await act(async () => { expect(await store.saveRoomEdit()).toBe(true); });
  await waitFor(() => expect(api.saveRoom).toHaveBeenCalledTimes(1), { timeout: 1500 });
  expect(api.saveRoom).toHaveBeenLastCalledWith([], expect.objectContaining({ placements: [{ ...lamp, off: true }] }));
  expect(JSON.parse(readStored('tasknook.isoRoom')).placements).toEqual([{ ...lamp, off: true }]);
});

it('holds classic-room edits in the same draft and protects it from visits and Escape', async () => {
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([]));
  act(() => { store.addRoomItem('plantstand'); });
  expect(store.roomEditMode).toBe(true);
  expect(store.roomPlacements).toHaveLength(1);
  act(() => { store.setRoomEditMode(false); });
  expect(store.roomEditMode).toBe(true);
  act(() => { expect(store.enterCommonRoom('willow-pond')).toBe(false); });
  expect(store.commonRoom).toBeNull();
  act(() => { store.cancelRoomEdit(); });
  expect(store.roomPlacements).toEqual([]);
  expect(store.roomEditMode).toBe(false);
});

it('keeps a new draft visible when an earlier visit request finishes', async () => {
  api.getRoom.mockResolvedValue({ placements: [], iso: { version: 2, w: 8, d: 8, placements: [] } });
  await boot();
  await waitFor(() => expect(store.isoRoom.placements).toEqual([]));
  const visit = deferred();
  api.friendRoom.mockReturnValueOnce(visit.promise);
  let visiting;
  act(() => { visiting = store.visitFriend({ id: 2 }); });
  act(() => { store.addIsoItem('bookshelf'); });
  await act(async () => { visit.resolve({ username: 'luna' }); expect(await visiting).toBe(false); });
  expect(store.visiting).toBeNull();
  expect(store.roomEditMode).toBe(true);
  expect(store.isoRoom.placements[0].item).toBe('bookshelf');
});

