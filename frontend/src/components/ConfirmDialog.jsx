import { useId, useLayoutEffect, useRef } from "react";
import { useI18n } from "../i18n/I18nProvider";
/** A deliberate pause before removing user data — a dialog, never a row whose
 * label morphs into “sure?”. The action remains explicit even during a run of
 * deletions, which is when a tiny state change is easiest to miss. */
export default function ConfirmDialog({ open, title, message, confirmLabel, onCancel, onConfirm }) {
  const { t: ui } = useI18n();
  const titleId = useId(), messageId = useId();
  const cancel = useRef(null), confirm = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    cancel.current?.focus();
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, [open]);

  const handleKey = event => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    } else if (event.key === "Tab") {
      // Both actions are always enabled. Wrap between them instead of
      // letting focus escape to controls behind the confirmation.
      const edge = event.shiftKey ? cancel.current : confirm.current;
      if (document.activeElement !== edge) return;
      event.preventDefault();
      (event.shiftKey ? confirm.current : cancel.current)?.focus();
    }
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-plum/45 p-4" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId}
        onKeyDown={handleKey} className="glass w-full max-w-sm rounded-2xl p-5 shadow-soft">
        <h2 id={titleId} className="text-base font-bold text-cream">{title}</h2>
        <p id={messageId} className="mt-2 text-sm text-petal/70">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" ref={cancel} onClick={onCancel} className="pill bg-white/10 px-3 py-1.5 text-sm font-semibold text-petal hover:bg-white/20">{ui("actions.cancel")}</button>
          <button type="button" ref={confirm} onClick={onConfirm} className="pill bg-danger/90 px-3 py-1.5 text-sm font-bold text-plum hover:bg-danger">{confirmLabel ?? ui("actions.delete")}</button>
        </div>
      </div>
    </div>
  );
}
