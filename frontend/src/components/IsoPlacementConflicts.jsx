import { project } from '../lib/iso';
import { footOf, ISO_ITEMS } from '../lib/isoRoom';

/** Front footprint edges underline each conflicting piece, even deselected.
 * Paint above furniture, without intercepting its placement/rotation controls. */
export default function IsoPlacementConflicts({ placements, conflictIds = [] }) {
  return placements.filter(p => conflictIds.includes(p.id)).map(p => {
    const [w, d] = footOf(p), at = project(p.gx, p.gy);
    const points = [[0, d], [w, d], [w, 0]].map(([x, y]) => {
      const point = project(x, y);
      return `${point.x},${point.y}`;
    }).join(' ');
    return <polyline key={p.id} data-placement-conflict={p.id}
      role="img" aria-label={`${ISO_ITEMS[p.item].label} conflicts with another item`}
      transform={`translate(${at.x},${at.y})`} points={points}
      fill="none" stroke="#ff6577" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
      vectorEffect="non-scaling-stroke" pointerEvents="none" />;
  });
}
