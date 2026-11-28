import { useEffect, useRef, useState } from 'react';
import { furniturePlacementError } from '../lib/isoRoom';
import { useEventCallback } from './useEventCallback';

/** One held item, including its supported group. Preview writes paint the room
 * but enter neither history nor persistence until Place succeeds. */
export function useFurniturePlacement({ roomRef, setRoom, commit, enabled, resetKey, showToast }) {
  const held = useRef(null);
  const [pendingId, setPendingId] = useState(null);
  const clear = useEventCallback(() => { held.current = null; setPendingId(null); });
  const cancel = useEventCallback(() => {
    if (!held.current) return;
    roomRef.current = held.current.before;
    setRoom(held.current.before);
    clear();
  });
  const guard = useEventCallback(() => {
    if (!held.current) return true;
    showToast('Place or cancel the current item first.');
    return false;
  });
  const preview = useEventCallback((id, update) => {
    if (held.current && held.current.id !== id) return guard();
    const before = roomRef.current, placements = update(before);
    if (!placements) { showToast('That preview does not fit this room.'); return false; }
    if (placements === before.placements) return true;
    if (!held.current) held.current = { id, before };
    setPendingId(id);
    const next = { ...before, placements };
    roomRef.current = next;
    setRoom(next);
    return true;
  });
  const error = held.current ? furniturePlacementError(held.current.before, roomRef.current) : null;
  const place = useEventCallback(() => {
    if (!held.current) return false;
    const next = roomRef.current;
    const problem = furniturePlacementError(held.current.before, next);
    if (problem) { showToast(problem); return false; }
    roomRef.current = held.current.before;
    clear();
    commit(next);
    return true;
  });
  useEffect(() => { clear(); }, [resetKey, clear]);
  useEffect(() => { if (!enabled) cancel(); }, [enabled, cancel]);
  return { pendingId, error, preview, place, cancel, clear, guard, isPending: useEventCallback(() => !!held.current) };
}
