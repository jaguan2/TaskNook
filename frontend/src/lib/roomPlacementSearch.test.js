import { expect, it } from 'vitest';
import { findFreeSpot } from './isoRoom';

it('uses an exact clear position and preserves half-grid tie breaking', () => {
  expect(findFreeSpot('chair', 0, { w: 48, d: 48 }, 22, 19, [])).toEqual({ gx: 22, gy: 19 });
  expect(findFreeSpot('chair', 0, { w: 3, d: 3 }, 1.25, 1.25, [])).toEqual({ gx: 1, gy: 1 });
  expect(findFreeSpot('chair', 0, { w: 3, d: 3 }, -0, -0, [])).toEqual({ gx: 0, gy: 0 });
  expect(findFreeSpot('chair', 0, { w: 3, d: 3 }, '0', '0', [])).toEqual({ gx: 0, gy: 0 });
});

it('searches beyond blocked preferred tiles and refuses a room without floor', () => {
  const room = { w: 3, d: 3, mask: ['000', '010', '000'] };
  expect(findFreeSpot('chair', 0, room, 0, 0, [])).toEqual({ gx: 1, gy: 1 });
  expect(findFreeSpot('bed', 0, room, 1, 1, [])).toBeNull();
  expect(findFreeSpot('chair', 0, { w: 3, d: 3 }, 0, 0,
    [{ item: 'chair', gx: 0, gy: 0 }])).toEqual({ gx: 0, gy: 1 });
});
