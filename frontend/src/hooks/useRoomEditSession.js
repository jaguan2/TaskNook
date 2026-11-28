import { useEffect, useRef, useState } from 'react';
import { useEventCallback } from './useEventCallback';

const sameRoom = (a, b) => !!a && !!b && (a.placements === b.placements && a.iso === b.iso && a.cottageView === b.cottageView && a.isoPreview === b.isoPreview
  || JSON.stringify(a) === JSON.stringify(b));

/** The visible room is a draft until Save succeeds. Persistence keeps its
 * previous snapshot throughout editing; failed saves leave the draft open. */
export function useRoomEditSession({ snapshot, restore, write, validate, showToast, resetKey, resetHistory, onClose, ready = true }) {
  const baseline = useRef(null);
  const writing = useRef(false);
  const [active, setActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = active && !sameRoom(snapshot, baseline.current);
  const begin = useEventCallback(() => {
    if (!ready) { showToast('Your room is still loading — try Decorate in a moment.'); return false; }
    if (baseline.current) return true;
    baseline.current = snapshot;
    setActive(true);
    return true;
  });
  const cancel = useEventCallback(() => {
    if (!baseline.current || writing.current) return;
    restore(baseline.current);
    resetHistory();
    baseline.current = null;
    setActive(false);
  });
  const save = useEventCallback(async () => {
    if (!baseline.current || writing.current) return false;
    const error = validate(baseline.current, snapshot);
    if (error) { showToast(error); return false; }
    if (sameRoom(snapshot, baseline.current)) { finish(snapshot); return true; }
    const submitted = snapshot;
    writing.current = true;
    setSaving(true);
    try {
      await write(submitted);
      finish(submitted);
      return true;
    } catch (error) {
      console.error('Failed to save decoration:', error);
      showToast("Couldn't save the room — your changes are still in Decorate 🌧️");
      return false;
    } finally { writing.current = false; setSaving(false); }
  });
  // Read the latest render after awaiting the write, rather than closing over
  // the submitted draft and silently discarding edits made while saving.
  const finish = useEventCallback(submitted => {
    if (sameRoom(snapshot, submitted)) {
      onClose();
      baseline.current = null;
      setActive(false);
    } else {
      baseline.current = submitted;
      showToast('Room saved. Your newer changes still need saving.');
    }
  });
  const setEditing = useEventCallback(on => {
    if (on) begin();
    else if (dirty) showToast('Save your changes or choose Cancel to discard them.');
    else cancel();
  });
  useEffect(() => {
    baseline.current = null;
    setActive(false);
  }, [resetKey]);
  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const isEditing = useEventCallback(() => !!baseline.current);
  return { active, dirty, saving, begin, save, cancel, setEditing, isEditing, original: active ? baseline.current : null };
}
