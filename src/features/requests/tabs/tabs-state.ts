// The logic of the request tabs, kept free of React so it can be tested on its own.
// See docs/design.md section 21.

export const MAX_TABS = 8;

/** Where an unsaved draft will be created. */
export type Target = { collectionId: string; folderId: string | null };

/**
 * One open tab. `requestId` is set for a saved request and null for an unsaved draft. `key` is
 * the tab's own identity: it stays the same when a draft is saved, so the tab keeps its place.
 */
export type Tab = { key: string; requestId: string | null; target: Target | null };

export type OpenResult = {
  tabs: Tab[];
  /** The tab to show, or null when it could not be opened because 8 tabs are already open. */
  key: string | null;
  full: boolean;
};

export function openSaved(tabs: Tab[], requestId: string, newKey: () => string): OpenResult {
  const existing = tabs.find((tab) => tab.requestId === requestId);
  if (existing) return { tabs, key: existing.key, full: false };
  if (tabs.length >= MAX_TABS) return { tabs, key: null, full: true };
  const key = newKey();
  return { tabs: [...tabs, { key, requestId, target: null }], key, full: false };
}

export function openDraft(tabs: Tab[], target: Target | null, newKey: () => string): OpenResult {
  if (tabs.length >= MAX_TABS) return { tabs, key: null, full: true };
  const key = newKey();
  return { tabs: [...tabs, { key, requestId: null, target }], key, full: false };
}

/** The tabs without `key`, and the tab to show next: the one to its right, else its left. */
export function closeTab(tabs: Tab[], key: string): { tabs: Tab[]; next: Tab | null } {
  const index = tabs.findIndex((tab) => tab.key === key);
  if (index < 0) return { tabs, next: null };
  const remaining = tabs.filter((tab) => tab.key !== key);
  return { tabs: remaining, next: remaining[index] ?? remaining[index - 1] ?? null };
}

/** A draft that has just been created on the server becomes the saved request, in the same tab. */
export const attachRequest = (tabs: Tab[], key: string, requestId: string): Tab[] =>
  tabs.map((tab) => (tab.key === key ? { ...tab, requestId } : tab));

/** A saved request that was deleted elsewhere stays open as an unsaved draft. */
export const toDraft = (tabs: Tab[], key: string, target: Target | null): Tab[] =>
  tabs.map((tab) => (tab.key === key ? { ...tab, requestId: null, target } : tab));

export const tabHref = (tab: Tab): string =>
  tab.requestId ? `/requests/${tab.requestId}` : `/requests/draft/${tab.key}`;

// ---- What is kept in the browser ----
//
// ONLY the ids of the open saved requests, in order, and which one was active. Never a name, a
// value, a credential, a draft or a response: those exist in memory only (design section 21.4).

export type StoredTabs = { ids: string[]; active: string | null };

export function serializeTabs(tabs: Tab[], activeKey: string | null): string {
  const saved = tabs.filter((tab): tab is Tab & { requestId: string } => tab.requestId !== null);
  const active = saved.find((tab) => tab.key === activeKey)?.requestId ?? null;
  const stored: StoredTabs = { ids: saved.map((tab) => tab.requestId), active };
  return JSON.stringify(stored);
}

// Request ids are UUIDs. Anything else in storage is ignored rather than trusted.
const ID_SHAPE = /^[A-Za-z0-9-]{1,64}$/;

/** Reads stored tabs defensively: wrong shapes, odd ids and too many entries are dropped. */
export function parseStoredTabs(text: string | null): StoredTabs {
  const empty: StoredTabs = { ids: [], active: null };
  if (!text) return empty;
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== 'object' || raw === null) return empty;
    const { ids, active } = raw as { ids?: unknown; active?: unknown };
    if (!Array.isArray(ids)) return empty;
    const clean = [
      ...new Set(ids.filter((id): id is string => typeof id === 'string' && ID_SHAPE.test(id))),
    ].slice(0, MAX_TABS);
    return {
      ids: clean,
      active: typeof active === 'string' && clean.includes(active) ? active : null,
    };
  } catch {
    return empty;
  }
}
