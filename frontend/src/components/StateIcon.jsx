/** Both glyphs share one slot, so changing state never replaces its control. */
export default function StateIcon({ active, off: Off, on: On, size = 16, className = '' }) {
  return <span className={`state-icon ${className}`} data-active={active ? 'true' : 'false'}
    style={{ width: size, height: size }} aria-hidden="true">
    <span className="state-icon-off"><Off size={size} /></span>
    <span className="state-icon-on"><On size={size} /></span>
  </span>;
}
