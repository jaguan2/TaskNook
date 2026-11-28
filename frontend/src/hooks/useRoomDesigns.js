import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { createWriteQueue } from '../lib/writeQueue';
import { validateDesignLibrary } from '../lib/roomDesigns';
import { useEventCallback } from './useEventCallback';

/** SQLite owns the library. A failed write retains the prior list and draft;
 * writes are serialized so a late rename cannot repaint an older library. */
export function useRoomDesigns({ userId, showToast }) {
  const [designs, setDesigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [limits, setLimits] = useState({ limit: 20, nameLimit: 40 });
  const epoch = useRef(0), generation = useRef(0), pending = useRef(0), queue = useRef(null);
  const apply = useEventCallback(data => {
    setDesigns(validateDesignLibrary(data));
    setLimits({ limit: data.limit, nameLimit: data.nameLimit });
    setError(null);
  });
  const reloadDesigns = useEventCallback(async () => {
    if (!userId || pending.current) return;
    const context = epoch.current;
    const version = ++generation.current;
    setLoading(true);
    try {
      const data = await api.listRoomDesigns();
      if (context === epoch.current && version === generation.current) apply(data);
    } catch (err) {
      if (context === epoch.current && version === generation.current) setError(err.message || 'Saved designs could not be loaded');
    } finally { if (context === epoch.current && version === generation.current) setLoading(false); }
  });
  useEffect(() => {
    epoch.current += 1;
    pending.current = 0; setBusy(false); setError(null); setDesigns([]);
    reloadDesigns();
    return () => { epoch.current += 1; };
  }, [userId, reloadDesigns]);
  if (!queue.current) queue.current = createWriteQueue(operation => operation());
  const write = useEventCallback(async (operation, message) => {
    if (loading || error || !userId) return false;
    const context = epoch.current;
    generation.current += 1;
    pending.current += 1;
    setBusy(true);
    try {
      const data = await queue.current(() => {
        if (context !== epoch.current) throw new Error('The active room changed');
        return operation();
      });
      // Queued operations each return the entire canonical collection.
      if (context !== epoch.current) return false;
      apply(data);
      showToast(message);
      return true;
    } catch (err) {
      if (context === epoch.current) showToast(err.message || "Couldn't update saved designs. Your design is unchanged.");
      return false;
    } finally {
      if (context === epoch.current) { pending.current -= 1; setBusy(pending.current > 0); }
    }
  });
  const saveDesign = useEventCallback((name, snapshot) => write(() => api.createRoomDesign(name, snapshot), 'Design saved to your library.'));
  const updateDesign = useEventCallback((id, patch) => write(() => api.updateRoomDesign(id, patch), 'Saved design updated.'));
  const deleteDesign = useEventCallback(id => write(() => api.deleteRoomDesign(id), 'Saved design deleted.'));
  return { designs, designsLoading: loading, designsError: error, designsBusy: busy, designLimit: limits.limit,
    designNameLimit: limits.nameLimit, reloadDesigns, saveDesign, updateDesign, deleteDesign };
}
