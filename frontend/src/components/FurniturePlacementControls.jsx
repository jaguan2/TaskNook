import { useI18n } from '../i18n/I18nProvider';

export default function FurniturePlacementControls({ error, onPlace, onCancel, className = '' }) {
  const { t } = useI18n();
  return <div role="toolbar" aria-label={t('room.item.placement')}
    className={`flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-night px-3 py-2 text-xs text-cream shadow-soft ${className}`}>
    <span role="status" className="w-full">{error || t('room.item.ready')}</span>
    <button type="button" disabled={!!error} onClick={onPlace} className="pill bg-glow px-3 py-2 text-plum disabled:opacity-40">{t('room.item.place')}</button>
    <button type="button" onClick={onCancel} className="pill bg-white/10 px-3 py-2">{t('room.item.cancel')}</button>
  </div>;
}
