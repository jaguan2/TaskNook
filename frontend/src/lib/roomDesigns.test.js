import { expect, it } from 'vitest';
import { makeRoomDesignSnapshot, prepareRoomDesign, validateDesignSnapshot } from './roomDesigns';

const shelf = { id: 'shelf', item: 'bookshelf', gx: 1, gy: 1, rot: 1, dimensions: { w: 3, d: 1 },
  tint: '#7799aa', decor: { layout: 'plants', bookColor: '#123456' } };
const room = placements => ({ version: 2, w: 8, d: 8, lighting: 'golden', walls: 'low',
  wallColors: { left: '#aabbcc' }, placements });
const capture = isoRoom => makeRoomDesignSnapshot({ isoPreview: true, isoRoom });

it('captures an independent, complete room design with finishes, sizes and settings', () => {
  const original = room([structuredClone(shelf)]);
  const saved = capture(original);
  expect(saved).toEqual({ version: 1, mode: 'iso', layout: { placements: [], iso: original } });
  original.placements[0].dimensions.w = 5;
  expect(saved.layout.iso.placements[0].dimensions).toEqual({ w: 3, d: 1 });
  expect(prepareRoomDesign(saved, room([])).iso.placements).toEqual([shelf]);
});

it('preserves current pet identity and growth, using saved positions without resurrecting removed actors', () => {
  const saved = capture(room([
    { id: 'pet', item: 'bunny', gx: 2, gy: 2, name: 'Old name', growth: { ageMs: 0, startedAt: null } },
    { id: 'removed', item: 'resident', gx: 3, gy: 3 },
  ]));
  const pet = { id: 'pet', item: 'bunny', gx: 4, gy: 4, name: 'Sprout', petForm: 'round', petSize: .83,
    growth: { ageMs: 123456789, startedAt: null } };
  const loaded = prepareRoomDesign(saved, room([pet]));
  expect(loaded.iso.placements).toEqual([{ ...pet, gx: 2, gy: 2 }]);
  expect(pet.gx).toBe(4);
  expect(saved.layout.iso.placements).toHaveLength(2);
});

it('relocates new residents to available seats and refuses a design that would strand a pet', () => {
  const person = { id: 'you', item: 'you', gx: 0, gy: 0 };
  const saved = capture({ version: 2, w: 3, d: 3, placements: [{ id: 'chair', item: 'chair', gx: .5, gy: .5 }] });
  const loaded = prepareRoomDesign(saved, room([person]));
  expect(loaded.mode).toBe('iso');
  expect(loaded.iso.placements.find(p => p.id === 'you')).toMatchObject({ item: 'you', gx: .5, gy: .5 });
  const full = capture({ version: 2, w: 3, d: 3, placements: [{ id: 'bed', item: 'bed', gx: 0, gy: 0, dimensions: { w: 3, d: 3 } }] });
  const before = room([{ id: 'pet', item: 'cat', gx: 5, gy: 5 }]);
  expect(prepareRoomDesign(full, before).error).toContain('no safe place');
  expect(before.placements[0]).toEqual({ id: 'pet', item: 'cat', gx: 5, gy: 5 });
});

it('keeps furniture and actor IDs distinct and preserves live residents absent from the snapshot', () => {
  const saved = capture(room([{ ...shelf, id: 'you' }]));
  const result = prepareRoomDesign(saved, room([{ id: 'you', item: 'you', gx: 5, gy: 5 }]));
  expect(result.iso.placements.map(p => p.id)).toEqual(['you-d1', 'you']);
});

it('supports classic designs and rejects incompatible snapshots without silently dropping pieces', () => {
  const saved = makeRoomDesignSnapshot({ isoPreview: false, cottageView: 'coast', roomPlacements: [] });
  expect(prepareRoomDesign(saved, room([]))).toEqual({ mode: 'classic', cottageView: 'coast', placements: [] });
  expect(validateDesignSnapshot({ ...saved, cottageView: 'unknown' })).toBeNull();
  expect(validateDesignSnapshot({ ...saved, layout: {} })).toBeNull();
  expect(prepareRoomDesign({ version: 2 }, room([])).error).toContain('cannot load');
  const unknown = capture(room([]));
  unknown.layout.iso.placements.push({ id: 'gone', item: 'unknown-furniture', gx: 0, gy: 0 });
  expect(prepareRoomDesign(unknown, room([])).error).toContain('cannot load');
});
