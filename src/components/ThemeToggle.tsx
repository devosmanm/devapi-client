import { useTheme } from '../lib/useTheme';
import { MoonIcon, SunIcon } from './icons';

/** Header button that switches between the light and the dark theme; the choice is remembered. */
export function ThemeToggle() {
  const { resolved, setPreference } = useTheme();
  const toDark = resolved === 'light';
  return (
    <button
      type="button"
      onClick={() => setPreference(toDark ? 'dark' : 'light')}
      aria-label={toDark ? 'Switch to dark theme' : 'Switch to light theme'}
      title={toDark ? 'Dark theme' : 'Light theme'}
      className="btn btn-ghost btn-sm px-2"
    >
      {toDark ? <MoonIcon className="size-5" /> : <SunIcon className="size-5" />}
    </button>
  );
}
