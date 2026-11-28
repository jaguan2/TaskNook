// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useRoomDesigns } from './useRoomDesigns';
import { api } from '../services/api';

vi.mock('../services/api', () => ({ api: {
  listRoomDesigns: vi.fn(), createRoomDesign: vi.fn(), updateRoomDesign: vi.fn(), deleteRoomDesign: vi.fn(),
} }));
const library = designs => ({ designs, limit: 20, nameLimit: 40 });
const design = { id: 'one', name: 'Reading room', updatedAt: '2026-11-16T12:00:00Z', snapshot: { version: 1, mode: 'iso', layout: { placements: [], iso: { w: 8, d: 8, placements: [] } } } };
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
beforeEach(() => { vi.resetAllMocks(); api.listRoomDesigns.mockResolvedValue(library([])); });
afterEach(cleanup);

it('retains the library on failed writes and applies confirmed saves, renames and deletes', async () => {
  const toast = vi.fn();
  const { result } = renderHook(() => useRoomDesigns({ userId: 1, showToast: toast }));
  await waitFor(() => expect(result.current.designsLoading).toBe(false));
  api.createRoomDesign.mockRejectedValueOnce(new Error('Disk unavailable'));
  await act(async () => expect(await result.current.saveDesign('Reading room', design.snapshot)).toBe(false));
  expect(result.current.designs).toEqual([]);
  expect(toast).toHaveBeenLastCalledWith('Disk unavailable');
  api.createRoomDesign.mockResolvedValue(library([design]));
  await act(async () => expect(await result.current.saveDesign('Reading room', design.snapshot)).toBe(true));
  expect(result.current.designs[0].name).toBe('Reading room');
  api.updateRoomDesign.mockResolvedValue(library([{ ...design, name: 'Winter room' }]));
  await act(async () => expect(await result.current.updateDesign('one', { name: 'Winter room' })).toBe(true));
  expect(result.current.designs[0].name).toBe('Winter room');
  api.deleteRoomDesign.mockRejectedValueOnce(new Error('Try later'));
  await act(async () => expect(await result.current.deleteDesign('one')).toBe(false));
  expect(result.current.designs[0].name).toBe('Winter room');
  api.deleteRoomDesign.mockResolvedValue(library([]));
  await act(async () => expect(await result.current.deleteDesign('one')).toBe(true));
  expect(result.current.designs).toEqual([]);
});

it('serializes mutations so the latest server result wins and keeps Busy until all finish', async () => {
  const { result } = renderHook(() => useRoomDesigns({ userId: 1, showToast: vi.fn() }));
  await waitFor(() => expect(result.current.designsLoading).toBe(false));
  const pending = deferred();
  api.createRoomDesign.mockReturnValueOnce(pending.promise);
  api.updateRoomDesign.mockResolvedValue(library([{ ...design, name: 'Renamed' }]));
  let first, second;
  act(() => { first = result.current.saveDesign(design.name, design.snapshot); second = result.current.updateDesign('one', { name: 'Renamed' }); });
  await waitFor(() => expect(api.createRoomDesign).toHaveBeenCalledTimes(1));
  expect(api.updateRoomDesign).not.toHaveBeenCalled();
  expect(result.current.designsBusy).toBe(true);
  await act(async () => { pending.resolve(library([design])); await first; await second; });
  expect(result.current.designs[0].name).toBe('Renamed');
  expect(result.current.designsBusy).toBe(false);
});

it('ignores a late library response belonging to an earlier account', async () => {
  const old = deferred();
  api.listRoomDesigns.mockReturnValueOnce(old.promise).mockResolvedValueOnce(library([{ ...design, name: 'New account' }]));
  const { result, rerender } = renderHook(userId => useRoomDesigns({ userId, showToast: vi.fn() }), { initialProps: 1 });
  rerender(2);
  await waitFor(() => expect(result.current.designs[0]?.name).toBe('New account'));
  await act(async () => old.resolve(library([design])));
  expect(result.current.designs[0].name).toBe('New account');
});

it('shows load failures and retries without treating an unreadable library as empty', async () => {
  api.listRoomDesigns.mockRejectedValueOnce(new Error('Library unavailable'));
  const { result } = renderHook(() => useRoomDesigns({ userId: 1, showToast: vi.fn() }));
  await waitFor(() => expect(result.current.designsError).toBe('Library unavailable'));
  await act(async () => expect(await result.current.saveDesign(design.name, design.snapshot)).toBe(false));
  expect(api.createRoomDesign).not.toHaveBeenCalled();
  await act(async () => result.current.reloadDesigns());
  expect(result.current.designsError).toBeNull();
});
