/** Keep controls and drafts mounted while their own surface opens/closes.
 * inert removes closed controls from both keyboard navigation and interaction. */
export default function Expandable({ open, id, children, className = '' }) {
  return <div id={id} className={`ui-expand ${className}`} data-open={open ? 'true' : 'false'}
    aria-hidden={!open} inert={open ? undefined : ''}>
    <div className="ui-expand-clip"><div className="ui-expand-content">{children}</div></div>
  </div>;
}
