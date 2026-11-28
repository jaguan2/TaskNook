import { useEffect, useRef } from 'react';

/** A short acknowledgement of an actual state change, never a timer tick or
 * an attempted network write. Individual scale leaves hover/drag transforms alone. */
export function useSelectionFeedback(value) {
  const ref = useRef(null);
  const previous = useRef(value);
  useEffect(() => {
    if (Object.is(previous.current, value)) return;
    previous.current = value;
    if (document.documentElement.dataset.motion === 'reduced') return;
    const animation = ref.current?.animate?.(
      [{ scale: '1', opacity: 1 }, { scale: '1.06', opacity: .85, offset: .35 }, { scale: '1', opacity: 1 }],
      { duration: 240, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [value]);
  return ref;
}
