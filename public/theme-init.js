/* global window, document */
// Runs before the page is drawn, so the saved theme shows from the first frame (no light flash in
// dark mode). Kept in sync with src/lib/theme.ts: same storage key, same rule for "system".
(function () {
  try {
    var saved = window.localStorage.getItem('devapi.theme');
    var dark =
      saved === 'dark' ||
      (saved !== 'light' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch {
    // Storage may be blocked; the stylesheet's light theme then applies.
  }
})();
