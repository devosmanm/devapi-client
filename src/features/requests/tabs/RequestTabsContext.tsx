import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useActiveWorkspaceId } from '../../auth';
import type { RequestFormValues } from '../types';
import {
  attachRequest,
  closeTab,
  MAX_TABS,
  openDraft,
  openSaved,
  parseStoredTabs,
  serializeTabs,
  tabHref,
  toDraft,
  type Tab,
  type Target,
} from './tabs-state';

/** What the tab strip shows about a tab. Set by the tab's own editor. */
export type TabMeta = { title: string; method: string | null; dirty: boolean };

/** Saves the tab's current edits. Used by the "Save" choice when closing a tab with changes. */
export type SaveHandler = () => Promise<{ ok: true } | { ok: false; message: string }>;

type Route =
  | { kind: 'saved'; id: string }
  | { kind: 'draft'; key: string }
  | { kind: 'new'; target: Target | null }
  | { kind: 'other' };

/** What the address means for the tabs. Only these shapes are recognised. */
export function parseRoute(pathname: string, search: string): Route {
  const draft = /^\/requests\/draft\/([^/]+)$/.exec(pathname);
  if (draft?.[1]) return { kind: 'draft', key: decodeURIComponent(draft[1]) };
  if (pathname === '/requests/new') {
    const params = new URLSearchParams(search);
    const collectionId = params.get('collectionId');
    return {
      kind: 'new',
      target: collectionId ? { collectionId, folderId: params.get('folderId') } : null,
    };
  }
  const saved = /^\/requests\/([^/]+)$/.exec(pathname);
  if (saved?.[1]) return { kind: 'saved', id: decodeURIComponent(saved[1]) };
  return { kind: 'other' };
}

type TabsApi = {
  tabs: Tab[];
  activeKey: string | null;
  /** True while the address is a request address (a tab, or the "new request" chooser). */
  onRequestRoute: boolean;
  meta: Record<string, TabMeta>;
  dirtyCount: number;
  /** Set when a request could not be opened because 8 tabs are already open. */
  limitMessage: string | null;
  /** Opens a new unsaved request, optionally starting with the given content (an import). */
  newDraft: (target?: Target | null, seed?: RequestFormValues) => void;
  /** Close a tab; a tab with unsaved changes asks Save, Discard or Cancel first. */
  requestClose: (key: string) => void;
  /** Close a tab without asking (its request was just deleted on purpose). */
  closeRequest: (requestId: string) => void;
  closing: string | null;
  cancelClosing: () => void;
  discardClosing: () => void;
  saveClosing: () => Promise<{ ok: true } | { ok: false; message: string }>;
  setMeta: (key: string, meta: TabMeta | null) => void;
  register: (key: string, handler: SaveHandler | null) => void;
  /** A draft has just been created on the server. */
  attach: (key: string, requestId: string) => void;
  /** A saved request was deleted elsewhere: keep its content as an unsaved draft. */
  keepAsDraft: (key: string, target: Target | null, values: RequestFormValues) => void;
  /** The content a kept draft starts with. Stays until the tab is closed. */
  getSeed: (key: string) => RequestFormValues | undefined;
};

const Context = createContext<TabsApi | null>(null);

export function useRequestTabs(): TabsApi {
  const value = useContext(Context);
  if (!value) throw new Error('useRequestTabs must be used inside RequestTabsProvider');
  return value;
}

const storageKey = (workspaceId: string) => `devapi.openTabs.${workspaceId}`;

function readStored(workspaceId: string | undefined): string | null {
  if (!workspaceId) return null;
  try {
    return window.localStorage.getItem(storageKey(workspaceId));
  } catch {
    return null; // storage can be blocked; tabs then simply are not remembered
  }
}

/**
 * Owns the request tabs. Everything about a tab's content lives in the tab's own mounted editor
 * (in memory); this holds the list, the limit, the unsaved flags, and the one thing written to
 * browser storage: the ids of the open saved requests and the active one (never any content).
 */
export function RequestTabsProvider({ children }: { children: ReactNode }) {
  const workspaceId = useActiveWorkspaceId();
  const location = useLocation();
  const navigate = useNavigate();

  const counter = useRef(0);
  const newKey = useCallback(() => `t${++counter.current}`, []);

  // Tabs reopen from the saved ids. Their content comes from the server, not from storage.
  const [tabs, setTabs] = useState<Tab[]>(() =>
    parseStoredTabs(readStored(workspaceId)).ids.map((requestId) => ({
      key: `t${++counter.current}`,
      requestId,
      target: null,
    })),
  );
  const [meta, setMetaState] = useState<Record<string, TabMeta>>({});
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const handlers = useRef(new Map<string, SaveHandler>());
  // A tab that has just changed between "draft" and "saved" changes its tab and its address in two
  // steps. For that moment the address must not be taken for a request with no tab, or a second
  // tab for the same request would open. Holds the request id to leave alone, once.
  const settling = useRef<string | null>(null);
  // A "new request" address opens one draft, however many times the effect below runs before the
  // address has moved on to that draft.
  const handledNew = useRef<string | null>(null);
  // Closing the tab that is showing removes it before the address moves to the next tab. For that
  // moment a draft's address must not be taken for a draft that has disappeared.
  const closingDraft = useRef<string | null>(null);
  const seeds = useRef(new Map<string, RequestFormValues>());

  const route = useMemo(
    () => parseRoute(location.pathname, location.search),
    [location.pathname, location.search],
  );

  // The address decides which tab is shown; opening an address opens its tab when there is room.
  useEffect(() => {
    if (settling.current && !(route.kind === 'saved' && route.id === settling.current)) {
      settling.current = null;
    }
    if (closingDraft.current && !(route.kind === 'draft' && route.key === closingDraft.current)) {
      closingDraft.current = null;
    }
    if (route.kind === 'saved') {
      if (settling.current === route.id) {
        if (tabs.some((tab) => tab.requestId === route.id)) settling.current = null;
        return;
      }
      const result = openSaved(tabs, route.id, newKey);
      if (result.tabs !== tabs) setTabs(result.tabs);
      setLimitMessage(
        result.full
          ? `You already have ${MAX_TABS} request tabs open. Close one to open another.`
          : null,
      );
    } else if (route.kind === 'new' && route.target) {
      if (handledNew.current === location.key) return;
      handledNew.current = location.key;
      const result = openDraft(tabs, route.target, newKey);
      if (result.key) {
        setTabs(result.tabs);
        setLimitMessage(null);
        void navigate(`/requests/draft/${result.key}`, { replace: true });
      } else {
        setLimitMessage(
          `You already have ${MAX_TABS} request tabs open. Close one to start a new request.`,
        );
      }
    } else if (route.kind === 'draft') {
      if (closingDraft.current === route.key) return;
      // A draft that no longer exists (for example after a reload) has nothing to show.
      if (!tabs.some((tab) => tab.key === route.key))
        void navigate('/dashboard', { replace: true });
      else setLimitMessage(null);
    } else {
      setLimitMessage(null);
    }
  }, [route, tabs, newKey, navigate, location.key]);

  const activeKey =
    route.kind === 'saved'
      ? (tabs.find((tab) => tab.requestId === route.id)?.key ?? null)
      : route.kind === 'draft'
        ? (tabs.find((tab) => tab.key === route.key)?.key ?? null)
        : null;

  // Remember which saved requests are open: ids only.
  useEffect(() => {
    if (!workspaceId) return;
    try {
      if (tabs.some((tab) => tab.requestId !== null)) {
        window.localStorage.setItem(storageKey(workspaceId), serializeTabs(tabs, activeKey));
      } else {
        window.localStorage.removeItem(storageKey(workspaceId));
      }
    } catch {
      /* storage can be blocked; ignore */
    }
  }, [tabs, activeKey, workspaceId]);

  const dirtyCount = Object.values(meta).filter((item) => item.dirty).length;

  // Closing or reloading the page cannot show our own question, but the browser can ask.
  useEffect(() => {
    if (dirtyCount === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirtyCount]);

  const setMeta = useCallback((key: string, value: TabMeta | null) => {
    setMetaState((previous) => {
      if (value === null) {
        if (!(key in previous)) return previous;
        const rest = { ...previous };
        delete rest[key];
        return rest;
      }
      const old = previous[key];
      if (
        old &&
        old.title === value.title &&
        old.method === value.method &&
        old.dirty === value.dirty
      )
        return previous;
      return { ...previous, [key]: value };
    });
  }, []);

  const register = useCallback((key: string, handler: SaveHandler | null) => {
    if (handler) handlers.current.set(key, handler);
    else handlers.current.delete(key);
  }, []);

  const closeNow = useCallback(
    (key: string) => {
      const result = closeTab(tabs, key);
      if (key === activeKey) {
        const closed = tabs.find((tab) => tab.key === key);
        if (closed?.requestId) settling.current = closed.requestId;
        else closingDraft.current = key;
      }
      setTabs(result.tabs);
      handlers.current.delete(key);
      seeds.current.delete(key);
      setClosing(null);
      if (key === activeKey)
        void navigate(result.next ? tabHref(result.next) : '/dashboard');
    },
    [tabs, activeKey, navigate],
  );

  const api: TabsApi = {
    tabs,
    activeKey,
    onRequestRoute: route.kind !== 'other',
    meta,
    dirtyCount,
    limitMessage,
    newDraft: (target = null, seed) => {
      const result = openDraft(tabs, target, newKey);
      if (!result.key) {
        setLimitMessage(
          `You already have ${MAX_TABS} request tabs open. Close one to start a new request.`,
        );
        return;
      }
      if (seed) seeds.current.set(result.key, seed);
      setTabs(result.tabs);
      setLimitMessage(null);
      void navigate(`/requests/draft/${result.key}`);
    },
    requestClose: (key) => {
      if (meta[key]?.dirty) setClosing(key);
      else closeNow(key);
    },
    closeRequest: (requestId) => {
      const tab = tabs.find((item) => item.requestId === requestId);
      if (tab) closeNow(tab.key);
    },
    closing,
    cancelClosing: () => setClosing(null),
    discardClosing: () => {
      if (closing) closeNow(closing);
    },
    saveClosing: async () => {
      if (!closing) return { ok: true };
      const handler = handlers.current.get(closing);
      const outcome = handler
        ? await handler()
        : ({ ok: false, message: 'This tab cannot be saved from here.' } as const);
      if (outcome.ok) closeNow(closing);
      return outcome;
    },
    setMeta,
    register,
    attach: (key, requestId) => {
      settling.current = requestId;
      setTabs((current) => attachRequest(current, key, requestId));
    },
    keepAsDraft: (key, target, values) => {
      seeds.current.set(key, values);
      const old = tabs.find((tab) => tab.key === key)?.requestId ?? null;
      if (old) settling.current = old;
      setTabs((current) => toDraft(current, key, target));
      if (key === activeKey) void navigate(`/requests/draft/${key}`, { replace: true });
    },
    getSeed: (key) => seeds.current.get(key),
  };

  return <Context.Provider value={api}>{children}</Context.Provider>;
}
