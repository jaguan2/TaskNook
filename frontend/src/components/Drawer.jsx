import { useId, useLayoutEffect, useRef } from "react";
import { motion, useDragControls } from "framer-motion";
import { Pin, PinOff, X } from "lucide-react";
import { shouldDismissAtEdge } from "../lib/widgetDrag";
import { useI18n } from "../i18n/I18nProvider";
import StateIcon from './StateIcon';
import { useSelectionFeedback } from '../hooks/useSelectionFeedback';

export default function Drawer({
  title,
  subtitle,
  pinned,
  onTogglePin,
  onClose,
  offset = 0,
  zIndex = 30,
  onPointerDownCapture,
  reduceMotion = false,
  children,
}) {
  const { t } = useI18n();
  const dragControls = useDragControls();
  const drawerRef = useRef(null);
  const titleId = useId();
  const titleRef = useRef(null);
  const opener = useRef(document.activeElement);
  const keyboardOpen = useRef(opener.current?.matches?.(':focus-visible'));
  const pinRef = useSelectionFeedback(pinned);
  useLayoutEffect(() => {
    const drawer = drawerRef.current, trigger = opener.current;
    return () => {
      if (drawer?.contains(document.activeElement) && trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <motion.aside
      ref={drawerRef}
      role="region" aria-labelledby={titleId}
      key="drawer"
      drag
      dragListener={false}
      dragControls={dragControls}
      dragMomentum={false}
      dragElastic={0}
      onDragEnd={() => {
        if (shouldDismissAtEdge(drawerRef.current?.getBoundingClientRect())) onClose();
      }}
      onPointerDownCapture={onPointerDownCapture}
      initial={{ x: reduceMotion ? 0 : 420, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: reduceMotion ? 0 : 420, opacity: 0 }}
      transition={reduceMotion ? { duration: .08 } : { type: "spring", stiffness: 430, damping: 38 }}
      onAnimationComplete={() => {
        // Honour focus already moved by the user or by a panel's own editor.
        if (keyboardOpen.current && document.activeElement === opener.current) titleRef.current?.focus({ preventScroll: true });
      }}
      // Positioned with explicit top/bottom (not a translate-y class):
      // framer-motion writes its own inline `transform` for the slide/drag,
      // which would silently overwrite any Tailwind translate and leave the
      // panel half off-screen.
      style={{
        top: `calc(4vh + ${offset}px)`,
        bottom: "4vh",
        // Stack offset, capped so the panel's left edge can never be pushed
        // off-screen on narrow viewports (width is min(92vw, 400px)).
        right: `min(calc(1rem + ${offset}px), calc(100vw - min(92vw, 400px) - 0.5rem))`,
        zIndex,
      }}
      /* z-30 puts the panel above the HUD it overlaps. It carried NO z-index,
         so it sat at z-auto under the to-do list (z-20) — and since the drawer
         is draggable and the list is pinned top-right, any panel moved near
         that corner had task rows and "+ New Task" printing straight through
         its header. Below the toast (z-50) and the clock cluster's popovers
         (z-40) on purpose: those are answers to something you just did, and
         must stay on top of the panel that prompted them. */
      className="app-drawer absolute z-30 flex w-[min(92vw,400px)] flex-col rounded-3xl glass shadow-soft"
    >
      <header
        onPointerDown={(e) => dragControls.start(e)}
        title={t("drawer.drag")}
        className="flex cursor-grab items-start justify-between border-b border-white/10 px-5 py-4 active:cursor-grabbing"
      >
        <div className="ui-stage-heading">
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="font-display text-lg font-bold text-cream">{title}</h2>
          {subtitle && <p className="text-xs text-petal/70">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          <button
            ref={pinRef} aria-pressed={pinned}
            onClick={onTogglePin}
            title={pinned ? t("drawer.unpin") : t("drawer.pin")}
            className={`pill grid h-8 w-8 place-items-center transition ${
              pinned ? "bg-glow text-plum" : "text-cream hover:bg-white/10"
            }`}
          >
            <StateIcon active={pinned} off={Pin} on={PinOff} size={15} />
          </button>
          <button
            onClick={onClose}
            title={t("drawer.close")}
            aria-label={t("drawer.close")}
            className="pill grid h-8 w-8 place-items-center text-cream hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>
      </header>
      <div className="cozy-scroll ui-stage-content flex-1 overflow-y-auto px-5 py-4">{children}</div>
    </motion.aside>
  );
}
