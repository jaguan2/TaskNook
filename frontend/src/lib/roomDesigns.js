import { COTTAGE_SETTINGS, validatePlacements } from './room';
import { ISO_ITEMS, ISO_MAX_ITEMS, clampIsoPlacement, findFreeSpot, footprintsOverlap,
  freeSeatSpot, personaCanSit, petCanStand, placementFloorFree, snapHalf, validateIsoLayout } from './isoRoom';

const actor = p => !!(ISO_ITEMS[p.item]?.persona || ISO_ITEMS[p.item]?.roamer);
const clone = value => JSON.parse(JSON.stringify(value));

/** Saved designs describe one view. Reject missing catalog pieces rather than
 * silently replacing an archived design with a partially loaded room. */
export function validateDesignSnapshot(raw) {
  if (raw?.version !== 1 || !['iso', 'classic'].includes(raw.mode) || !raw.layout) return null;
  if (raw.mode === 'classic') {
    if (!Array.isArray(raw.layout.placements)) return null;
    const placements = validatePlacements(raw.layout.placements);
    if (!placements || placements.length !== raw.layout.placements.length || !Object.hasOwn(COTTAGE_SETTINGS, raw.cottageView)) return null;
    return clone({ version: 1, mode: 'classic', cottageView: raw.cottageView, layout: { placements, iso: null } });
  }
  const source = raw.layout.iso;
  if (!source || !Array.isArray(source.placements) || !Number.isInteger(source.w) || !Number.isInteger(source.d)) return null;
  const iso = validateIsoLayout(source);
  if (!iso || iso.w !== source.w || iso.d !== source.d || iso.placements.length !== source.placements.length) return null;
  return clone({ version: 1, mode: 'iso', layout: { placements: [], iso } });
}

export function makeRoomDesignSnapshot({ isoPreview, isoRoom, roomPlacements, cottageView }) {
  return validateDesignSnapshot(isoPreview
    ? { version: 1, mode: 'iso', layout: { placements: [], iso: isoRoom } }
    : { version: 1, mode: 'classic', cottageView, layout: { placements: roomPlacements } });
}

/** Keep the current residents/pets and their growth/identity. Saved actor
 * positions are only anchors; a design never resurrects a removed pet. */
export function prepareRoomDesign(raw, currentIso) {
  const snapshot = validateDesignSnapshot(raw);
  if (!snapshot) return { error: 'This design contains room data this version cannot load.' };
  if (snapshot.mode === 'classic') return { mode: 'classic', placements: snapshot.layout.placements, cottageView: snapshot.cottageView };
  const saved = snapshot.layout.iso, liveActors = currentIso.placements.filter(actor);
  const anchors = new Map(saved.placements.filter(actor).map(p => [p.id, p]));
  const used = new Set(liveActors.map(p => p.id));
  let suffix = 0;
  const furniture = saved.placements.filter(p => !actor(p)).map(p => {
    let id = p.id;
    while (used.has(id)) id = `${p.id.slice(0, 24)}-d${++suffix}`;
    used.add(id);
    return { ...p, id };
  });
  if (furniture.length + liveActors.length > ISO_MAX_ITEMS)
    return { error: 'This design has no room for all your current residents and pets. Free up some pieces first.' };
  const iso = { ...saved, placements: furniture };
  const placedActors = [];
  for (const person of liveActors) {
    const anchor = anchors.get(person.id);
    const preferred = anchor?.item === person.item ? anchor : person;
    const fits = at => {
      if (!at) return false;
      const candidate = { ...person, ...at };
      return placementFloorFree(candidate, iso)
        && (ISO_ITEMS[person.item].persona
          ? personaCanSit(at.gx, at.gy, iso, iso.placements, person.id)
          : petCanStand(at.gx, at.gy, iso, iso.placements, person.id, person.item))
        && !placedActors.some(other => footprintsOverlap(candidate, other));
    };
    const clamp = clampIsoPlacement(person, snapHalf(preferred.gx), snapHalf(preferred.gy), iso);
    let at = fits(clamp) ? clamp : null;
    if (!at && ISO_ITEMS[person.item].persona) {
      const seat = freeSeatSpot(iso.placements, person.item);
      const seated = seat && { gx: snapHalf(seat.gx), gy: snapHalf(seat.gy) };
      if (fits(seated)) at = seated;
    }
    if (!at) at = findFreeSpot(person, person.rot || 0, iso, preferred.gx, preferred.gy, iso.placements);
    if (!at || !fits(at)) return { error: 'This design leaves no safe place for your current residents or pets. Their room has not been changed.' };
    const placed = { ...person, ...at };
    iso.placements.push(placed);
    placedActors.push(placed);
  }
  return { mode: 'iso', iso };
}

export function validateDesignLibrary(data) {
  if (!Array.isArray(data?.designs)) throw new Error('Saved designs could not be read');
  if (data.designs.some(d => !d || typeof d.id !== 'string' || !d.id || typeof d.name !== 'string'
    || !d.name.trim() || !Number.isFinite(Date.parse(d.updatedAt)) || !d.snapshot)) throw new Error('Saved designs could not be read');
  // Preserve snapshots as delivered. An older app must not discard future data;
  // compatibility is checked when loading, not when listing or renaming it.
  return data.designs;
}
