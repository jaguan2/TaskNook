// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useChatController } from './useChatController';
import { api } from '../services/api';

vi.mock('../services/api', () => ({ api: { listChats: vi.fn() } }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('refreshes when the account changes, while profile updates keep the loaded chat list', async () => {
  api.listChats.mockResolvedValueOnce([{ id: 10 }]).mockResolvedValueOnce([{ id: 20 }]);
  const base = { friends: [], booting: false, language: 'en', showToast: vi.fn(),
    addBond: vi.fn(), bondLevelOf: vi.fn(), recordNeighbour: vi.fn(), recordChallengeEvent: vi.fn() };
  const { result, rerender } = renderHook(({ user }) => useChatController({ ...base, user }),
    { initialProps: { user: { id: 1, displayName: 'You' } } });
  await waitFor(() => expect(result.current.chats).toEqual([{ id: 10 }]));
  rerender({ user: { id: 1, displayName: 'Renamed' } });
  expect(api.listChats).toHaveBeenCalledTimes(1);
  expect(result.current.chats).toEqual([{ id: 10 }]);
  rerender({ user: { id: 2, displayName: 'Other account' } });
  await waitFor(() => expect(result.current.chats).toEqual([{ id: 20 }]));
  expect(api.listChats).toHaveBeenCalledTimes(2);
});
