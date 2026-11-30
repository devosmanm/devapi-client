import { useSyncExternalStore } from 'react';
import {
  readPreference,
  resolveTheme,
  setPreference,
  subscribeTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './theme';

/** The chosen theme (light, dark or follow the system), the one actually showing, and a setter. */
export function useTheme(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
} {
  const preference = useSyncExternalStore(subscribeTheme, readPreference, () => 'system' as const);
  const resolved = useSyncExternalStore(
    subscribeTheme,
    () => resolveTheme(readPreference()),
    () => 'light' as const,
  );
  return { preference, resolved, setPreference };
}
