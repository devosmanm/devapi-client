import { useState } from 'react';

/** Remembered in this browser, so the notice is shown once. */
export const DEMO_NOTICE_KEY = 'devapi.demoNoticeSeen';

function alreadySeen(): boolean {
  try {
    return window.localStorage.getItem(DEMO_NOTICE_KEY) === '1';
  } catch {
    // Storage can be blocked. Then the notice simply shows again on the next visit.
    return false;
  }
}

/**
 * A small notice, like a cookie banner, that tells visitors this is a demo and that the limits on
 * sending requests are there to prevent misuse. It is not a dialog: it takes no focus and blocks
 * nothing. OK hides it and remembers that in this browser.
 */
export function DemoNotice() {
  const [visible, setVisible] = useState(() => !alreadySeen());
  if (!visible) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(DEMO_NOTICE_KEY, '1');
    } catch {
      // Not remembered, but it is hidden for the rest of this visit.
    }
    setVisible(false);
  }

  return (
    <aside
      aria-label="Demo notice"
      className="demo-notice card fixed inset-x-3 bottom-3 z-40 p-4 sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-96"
    >
      <p className="text-sm font-semibold">This is a demo</p>
      <p className="mt-1 text-sm text-fg-secondary">
        DevAPI Studio is a demo version. To prevent misuse, sending requests is limited: a small
        daily allowance and approved practice APIs only (when the demo trial is enabled).
      </p>
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={dismiss} className="btn btn-primary btn-sm">
          OK
        </button>
      </div>
    </aside>
  );
}
