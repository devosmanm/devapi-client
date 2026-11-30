import { useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query currently matches. Where the browser cannot answer (tests), the
 * `fallback` is used, so the desktop layout is the default there.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', notify);
      return () => list?.removeEventListener('change', notify);
    },
    () => window.matchMedia?.(query).matches ?? fallback,
    () => fallback,
  );
}
