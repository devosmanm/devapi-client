// Safe handling of text and values that come from an imported specification. The document is
// untrusted: everything read from it is checked here before any component shows it, and no
// component ever renders it as HTML.

export const MAX_TEXT_CHARS = 4000;
export const MAX_NAME_CHARS = 300;

export type Json = Record<string, unknown>;

export const isRecord = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** A property read only if the object really owns it, so nothing is ever taken from a prototype. */
export function own(object: unknown, key: string): unknown {
  if (!isRecord(object) || key === '__proto__') return undefined;
  return Object.prototype.hasOwnProperty.call(object, key) ? object[key] : undefined;
}

/** A record's own entries, leaving out the one key that behaves specially in objects. */
export function entriesOf(object: unknown): [string, unknown][] {
  if (!isRecord(object)) return [];
  return Object.entries(object).filter(([key]) => key !== '__proto__');
}

export const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

export const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Shortens text for display. Never throws and never returns more than `max` characters. */
export function clip(text: string, max = MAX_TEXT_CHARS): { text: string; clipped: boolean } {
  return text.length > max ? { text: text.slice(0, max), clipped: true } : { text, clipped: false };
}

/** A name or short label from the document, shortened. */
export function label(value: unknown, fallback = ''): string {
  const text = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  return text === '' ? fallback : clip(text, MAX_NAME_CHARS).text;
}

/** Blank-line separated paragraphs. Line breaks inside a paragraph are kept by the display. */
export function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

/**
 * The address if it is a plain http or https URL, otherwise null. This is the only way a link from
 * a specification can become clickable, so "javascript:", "data:", "file:" and the like never can.
 */
export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username !== '' || url.password !== '') return null;
    return url.href;
  } catch {
    return null;
  }
}

/** JSON text of any value, for showing examples and enum values. Never throws. */
export function jsonText(
  value: unknown,
  max = 20_000,
  space = 2,
): { text: string; clipped: boolean } {
  let text: string;
  try {
    text = JSON.stringify(value, null, space) ?? String(value);
  } catch {
    text = '(this value cannot be shown)';
  }
  return clip(text, max);
}
