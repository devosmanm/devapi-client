import { SECRET_MASK } from '../../lib/secret-mask';
import type { Environment } from './types';

// The same placeholder rule the server uses: {{name}}, spaces inside the braces ignored.
const PLACEHOLDER = /\{\{\s*([^{}]*?)\s*\}\}/g;

/** The distinct {{names}} in a piece of text, in order of appearance. */
export function placeholdersIn(text: string): string[] {
  const names: string[] = [];
  for (const match of text.matchAll(PLACEHOLDER)) {
    const name = (match[1] ?? '').trim();
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

export type Resolution = {
  /** Names used in the text that the environment does not define (or all of them, with no environment). */
  unresolved: string[];
  /**
   * The text with plain variables filled in. A secret is shown as the mask, never its value
   * (the browser does not have it).
   */
  preview: string | null;
};

/**
 * What a URL would turn into with the chosen environment. Only for showing the user: the server
 * does the real substitution when sending.
 */
export function resolveForDisplay(text: string, environment: Environment | null): Resolution {
  const names = placeholdersIn(text);
  if (names.length === 0) return { unresolved: [], preview: null };
  if (!environment) return { unresolved: names, preview: null };

  const byName = new Map(environment.variables.map((variable) => [variable.key, variable]));
  const unresolved = names.filter((name) => !byName.has(name));
  const preview = text.replace(PLACEHOLDER, (placeholder, inner: string) => {
    const found = byName.get(inner.trim());
    if (!found) return placeholder;
    return found.isSecret ? SECRET_MASK : found.value;
  });
  return { unresolved, preview };
}
