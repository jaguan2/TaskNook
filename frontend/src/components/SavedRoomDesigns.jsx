import { useMemo, useState } from 'react';
import { useRoomStore } from '../store';
import { useArmed } from '../hooks/useArmed';
import { useI18n } from '../i18n/I18nProvider';
import { validateDesignSnapshot } from '../lib/roomDesigns';
import { IsoPresetPreview } from './IsoRoomPreviews';
import Cottage from './Cottage';

function DesignPreview({ snapshot }) {
  const clean = useMemo(() => validateDesignSnapshot(snapshot), [snapshot]);
  const preset = useMemo(() => clean?.mode === 'iso'
    ? { size: clean.layout.iso, items: clean.layout.iso.placements } : null, [clean]);
  if (!clean) return <p className="p-3 text-xs text-petal">This design requires a different version of TaskNook.</p>;
  if (preset) return <div className="flex h-40 items-center justify-center overflow-hidden rounded-xl bg-night/40" aria-label="Saved room preview"><IsoPresetPreview preset={preset} /></div>;
  return <div className="relative h-40 overflow-hidden rounded-xl bg-night/40" aria-label="Saved room preview">
    <Cottage preview room={clean.layout.placements} setting={clean.cottageView} timeOfDay="day" weather="off" reduceMotion paused />
  </div>;
}

function DesignCard({ design, expanded, onToggle, busy, dirty, nameLimit, onLoad, onUpdate, onDelete }) {
  const { t, formatDate } = useI18n();
  const [armed, arm] = useArmed();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(design.name);
  const [working, setWorking] = useState(false);
  const disabled = busy || working;
  const rename = async event => {
    event.preventDefault(); setWorking(true);
    try { if (await onUpdate(design.id, name)) setRenaming(false); }
    finally { setWorking(false); }
  };
  const snapshot = design.snapshot;
  const count = snapshot.mode === 'iso' ? snapshot.layout?.iso?.placements?.length : snapshot.layout?.placements?.length;
  return <article className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-3" aria-label={design.name}>
    <button type="button" aria-expanded={expanded} onClick={onToggle}
      className="w-full text-left">
      <span className="block break-words text-sm font-semibold text-cream">{design.name}</span>
      <span className="block text-[10px] text-petal/60">
        {snapshot.mode === 'iso' ? t('room.designs.iso') : t('room.designs.classic')} · {t('room.designs.pieces', { count: count ?? 0 })}
        {' · '}{formatDate(design.updatedAt, { dateStyle: 'medium' })}
      </span>
    </button>
    {expanded && <DesignPreview snapshot={snapshot} />}
    {renaming ? <form onSubmit={rename} className="flex flex-wrap gap-2">
      <input aria-label={t('room.designs.renameName')} value={name} disabled={disabled} onChange={e => setName(e.target.value)} maxLength={nameLimit}
        className="min-w-0 flex-1 rounded-lg bg-night/60 px-2 py-2 text-xs text-cream" />
      <button disabled={disabled || !name.trim()} className="pill bg-glow px-3 py-2 text-xs text-plum">{t('room.designs.rename')}</button>
      <button type="button" disabled={disabled} onClick={() => setRenaming(false)} className="pill px-2 py-2 text-xs text-petal">{t('actions.cancel')}</button>
    </form> : <div className="flex flex-wrap gap-2 text-xs">
      <button type="button" disabled={disabled} onClick={() => dirty ? arm('load', () => onLoad(design.id)) : onLoad(design.id)}
        className="pill bg-glow px-3 py-2 font-semibold text-plum disabled:opacity-40">
        {t(armed === 'load' ? 'room.designs.replaceDraft' : 'room.designs.load')}
      </button>
      <button type="button" disabled={disabled} onClick={() => arm('update', () => onUpdate(design.id))}
        className="pill bg-white/10 px-3 py-2 text-cream disabled:opacity-40">
        {t(armed === 'update' ? 'room.designs.confirmUpdate' : 'room.designs.update')}
      </button>
      <button type="button" disabled={disabled} onClick={() => { setName(design.name); setRenaming(true); }}
        className="pill bg-white/10 px-3 py-2 text-petal">{t('room.designs.rename')}</button>
      <button type="button" disabled={disabled} onClick={() => arm('delete', () => onDelete(design.id))}
        className="pill bg-white/5 px-3 py-2 text-rose">{t(armed === 'delete' ? 'room.designs.confirmDelete' : 'room.designs.delete')}</button>
    </div>}
  </article>;
}

export default function SavedRoomDesigns() {
  const { t } = useI18n();
  const { roomDesigns, designsLoading, designsError, designsBusy, designLimit, designNameLimit, reloadDesigns,
    saveRoomDesign, updateRoomDesign, deleteRoomDesign, loadRoomDesign, roomEditDirty, pendingIsoItemId } = useRoomStore();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const blocked = designsBusy || designsLoading || !!designsError || saving;
  const canSave = !blocked && !pendingIsoItemId && roomDesigns.length < designLimit && !!name.trim();
  const save = async event => {
    event.preventDefault();
    if (!canSave) return;
    const submittedName = name;
    setSaving(true);
    try {
      if (await saveRoomDesign(submittedName)) setName(current => current === submittedName ? '' : current);
    }
    finally { setSaving(false); }
  };
  return <section className="space-y-4" aria-label={t('room.designs.title')}>
    <div>
      <h3 className="text-sm font-semibold text-cream">{t('room.designs.title')} <span className="text-xs text-petal/60">{roomDesigns.length}/{designLimit}</span></h3>
      <p className="mt-1 text-xs leading-relaxed text-petal/70">{t('room.designs.help')}</p>
      <p className="mt-1 text-[10px] leading-relaxed text-petal/55">{t('room.designs.people')}</p>
    </div>
    <form onSubmit={save} className="space-y-2 rounded-2xl bg-white/5 p-3">
      <label className="block text-xs text-petal">{t('room.designs.name')}
        <input value={name} onChange={e => setName(e.target.value)} maxLength={designNameLimit}
          className="mt-1 w-full rounded-xl border border-white/10 bg-night/60 px-3 py-2 text-sm text-cream" />
      </label>
      <button disabled={!canSave}
        className="pill w-full bg-glow px-3 py-2 text-xs font-semibold text-plum disabled:opacity-40">{t(saving ? 'room.designs.saving' : 'room.designs.save')}</button>
      {pendingIsoItemId && <p className="text-xs text-petal">{t('room.designs.placeFirst')}</p>}
      {roomDesigns.length >= designLimit && <p className="text-xs text-petal">{t('room.designs.full')}</p>}
    </form>
    {designsLoading && <p role="status" className="text-xs text-petal">{t('room.designs.loading')}</p>}
    {designsError && <div role="alert" className="space-y-2 rounded-xl bg-rose/10 p-3 text-xs text-petal">
      <p>{designsError}</p><button type="button" disabled={designsBusy} onClick={reloadDesigns} className="pill bg-white/10 px-3 py-2">{t('room.designs.retry')}</button>
    </div>}
    {!designsLoading && !designsError && !roomDesigns.length && <p className="text-xs text-petal/60">{t('room.designs.empty')}</p>}
    {roomDesigns.map(design => <DesignCard key={design.id} design={design} expanded={expandedId === design.id}
      onToggle={() => setExpandedId(value => value === design.id ? null : design.id)} busy={blocked || !!pendingIsoItemId} dirty={roomEditDirty}
      nameLimit={designNameLimit} onLoad={loadRoomDesign} onUpdate={updateRoomDesign} onDelete={deleteRoomDesign} />)}
  </section>;
}
