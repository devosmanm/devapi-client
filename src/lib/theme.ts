export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

/** Same key as public/theme-init.js, which applies the saved theme before the first paint. */
export const THEME_STORAGE_KEY = 'devapi.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const isPreference = (value: unknown): value is ThemePreference =>
  value === 'light' || value === 'dark' || value === 'system';

// Only used when the browser refuses to save the choice, so it still works for this visit. What is
// saved in the browser always wins (it is also how other tabs agree).
let current: ThemePreference | null = null;
const listeners = new Set<() => void>();

export function readPreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isPreference(saved)) return saved;
  } catch {
    // Storage can be unavailable (private mode, blocked cookies); fall through to the default.
  }
  return current ?? 'system';
}

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  if (preference !== 'system') return preference;
  return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
}

function apply() {
  const resolved = resolveTheme(readPreference());
  document.documentElement.dataset['theme'] = resolved;
}

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Saves the choice (it is remembered the next time the app is opened) and applies it at once. */
export function setPreference(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    current = null;
  } catch {
    // Not saved, but it still applies for this visit.
    current = preference;
  }
  apply();
  emit();
}

/** Applies the saved theme and keeps it right when the system theme or another tab changes. */
export function initTheme(): void {
  apply();
  window.matchMedia?.(DARK_QUERY).addEventListener('change', () => {
    if (readPreference() === 'system') {
      apply();
      emit();
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    current = null;
    apply();
    emit();
  });
}
