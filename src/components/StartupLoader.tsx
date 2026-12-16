import { useEffect, useState } from 'react';

/** How long the loader waits before it explains the delay, so a quick start shows no note. */
export const SLOW_NOTE_AFTER_MS = 2000;

/**
 * The full-screen loader shown while the app waits for the server's first answer. A free host puts
 * an idle server to sleep, so the first visit can take up to a minute; after a moment the loader
 * says so, instead of leaving a bare "Loading…". The ring stops under reduced motion.
 */
export function StartupLoader() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_NOTE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center"
    >
      <span aria-hidden className="relative flex size-20 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <span className="flex size-11 items-center justify-center rounded-lg bg-brand-600 font-mono text-lg font-bold text-white">
          D
        </span>
      </span>
      <p className="text-base font-semibold">Loading DevAPI Studio…</p>
      {slow && (
        <p className="max-w-sm text-sm leading-6 text-fg-secondary">
          The server is waking up. Please wait a few seconds. On this demo the first visit can take
          up to a minute.
        </p>
      )}
    </div>
  );
}
