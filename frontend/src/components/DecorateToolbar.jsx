import { Check, Redo2, Sofa, Undo2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useArmed } from '../hooks/useArmed';

export default function DecorateToolbar({ onBrowse, onSave, onCancel, dirty, saving, onUndo, onRedo, canUndo, canRedo }) {
  const { t } = useI18n();
  const [armed, arm] = useArmed();
  return <div className="decorate-toolbar room-action-chip glass absolute z-40 flex h-11 items-center gap-1 rounded-full px-2 shadow-soft"
    role="toolbar" aria-label="Decorate mode">
    <button type="button" onClick={onBrowse} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-cream hover:bg-white/10"><Sofa size={15} />Furniture</button>
    <span className="mx-1 h-5 border-l border-white/15" />
    <button type="button" onClick={onUndo} disabled={!canUndo} aria-label="Undo room edit" title="Undo · Ctrl+Z" className="editor-toolbar-icon"><Undo2 size={17} /></button>
    <button type="button" onClick={onRedo} disabled={!canRedo} aria-label="Redo room edit" title="Redo · Ctrl+Shift+Z" className="editor-toolbar-icon"><Redo2 size={17} /></button>
    <button type="button" disabled={saving} onClick={() => dirty ? arm('cancel', onCancel) : onCancel()} className="h-8 rounded-full px-2 text-xs text-petal hover:bg-white/10 disabled:opacity-40">{t(armed === 'cancel' ? 'room.decorate.discard' : 'actions.cancel')}</button>
    <button type="button" disabled={saving} onClick={onSave} className="ml-1 flex h-8 items-center gap-1 rounded-full bg-glow px-3 text-xs font-semibold text-plum hover:bg-amber disabled:opacity-50"><Check size={14} />{t(saving ? 'room.decorate.saving' : 'room.decorate.save')}</button>
  </div>;
}
