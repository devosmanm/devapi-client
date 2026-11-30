import { isRecord, own, str } from './text';

// "$ref" handling. Only references INSIDE the same document ("#/components/schemas/Pet") are
// followed. Anything else is reported and never loaded: the viewer makes no network requests.

export const MAX_REF_CHAIN = 10;

export type Resolved =
  | { ok: true; value: unknown; name: string | null }
  | { ok: false; reason: 'external' | 'missing' | 'cycle' | 'invalid'; ref: string };

/** The name when a reference points at "#/components/<section>/<name>", otherwise null. */
export function componentName(ref: string, section: string): string | null {
  const prefix = `#/components/${section}/`;
  if (!ref.startsWith(prefix)) return null;
  const rest = ref.slice(prefix.length);
  if (rest === '' || rest.includes('/')) return null;
  return decodePointerPart(rest);
}

function decodePointerPart(part: string): string {
  let decoded = part;
  try {
    decoded = decodeURIComponent(part);
  } catch {
    /* keep it as written */
  }
  return decoded.replace(/~1/g, '/').replace(/~0/g, '~');
}

/** Follows a JSON Pointer inside the document through own properties only. */
function pointer(document: unknown, ref: string): unknown {
  if (ref === '#') return document;
  if (!ref.startsWith('#/')) return undefined;
  let current: unknown = document;
  for (const raw of ref.slice(2).split('/')) {
    const key = decodePointerPart(raw);
    if (Array.isArray(current)) {
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return undefined;
      current = current[index];
    } else if (isRecord(current)) {
      const next = own(current, key);
      if (next === undefined) return undefined;
      current = next;
    } else {
      return undefined;
    }
  }
  return current;
}

/**
 * Resolves a node that may be a reference, following a chain of references (a reference to a
 * reference) up to a fixed length and stopping at a cycle.
 */
export function resolve(document: unknown, node: unknown, section: string): Resolved {
  const seen = new Set<string>();
  let current = node;
  let name: string | null = null;
  for (let step = 0; step < MAX_REF_CHAIN; step += 1) {
    const ref = isRecord(current) ? str(own(current, '$ref')) : undefined;
    if (ref === undefined) {
      return { ok: true, value: current, name };
    }
    if (!ref.startsWith('#')) return { ok: false, reason: 'external', ref };
    if (seen.has(ref)) return { ok: false, reason: 'cycle', ref };
    seen.add(ref);
    name = componentName(ref, section) ?? name;
    const target = pointer(document, ref);
    if (target === undefined) return { ok: false, reason: 'missing', ref };
    current = target;
  }
  return {
    ok: false,
    reason: 'invalid',
    ref: str(isRecord(node) ? own(node, '$ref') : undefined) ?? '',
  };
}
