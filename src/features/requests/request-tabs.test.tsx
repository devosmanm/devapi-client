import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import type { CollectionNode } from '../collections';
import type { SavedRequest } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const WS = '/api/v1/workspaces/w1';
const STORAGE = 'devapi.openTabs.w1';

const req = (id: string, name: string, over: Partial<SavedRequest> = {}): SavedRequest => ({
  id,
  collectionId: 'c1',
  folderId: null,
  name,
  method: 'GET',
  urlTemplate: `https://api.example.test/${id}`,
  description: null,
  config: { queryParams: [], headers: [], body: { type: 'none' } },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

const NAMES = [
  'List users',
  'Other request',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
];
const all = NAMES.map((name, index) => req(`r${index + 1}`, name));

const tree: CollectionNode[] = [
  {
    id: 'c1',
    name: 'Users API',
    description: null,
    sortOrder: 0,
    folders: [],
    requests: all.map((r, index) => ({ id: r.id, name: r.name, method: 'GET', sortOrder: index })),
  },
];

type Extra = Record<string, unknown>;

/** A fake API where PATCH updates the stored request, like the real server does. */
function setup(extra: Extra = {}) {
  const store = new Map(all.map((r) => [r.id, r]));
  const mocks = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/collections`]: { body: { data: tree } },
    ...Object.fromEntries(
      all.flatMap((r) => [
        [`GET ${WS}/requests/${r.id}`, () => ({ body: { data: store.get(r.id) } })],
        [
          `PATCH ${WS}/requests/${r.id}`,
          ({ body }: { body: unknown }) => {
            const next = {
              ...store.get(r.id),
              ...(body as object),
              updatedAt: '2026-02-02T00:00:00.000Z',
            } as SavedRequest;
            store.set(r.id, next);
            return { body: { data: next } };
          },
        ],
      ]),
    ),
    ...extra,
  });
  return { ...mocks, store };
}

const strip = () => screen.getByRole('tablist', { name: 'Open requests' });
const stripTabs = () => within(strip()).getAllByRole('tab');
const stripTab = (name: RegExp) => within(strip()).getByRole('tab', { name });
const active = () => document.querySelector('[id^="tab-panel-"]:not([hidden])') as HTMLElement;
const nameField = () => within(active()).getByLabelText('Name') as HTMLInputElement;
const sidebarLink = (name: RegExp) =>
  within(screen.getByRole('navigation', { name: 'Collections' })).getByRole('link', { name });

async function openTwo() {
  renderApp('/requests/r1');
  await waitFor(() => expect(nameField().value).toBe('List users'));
  fireEvent.click(sidebarLink(/Other request/));
  await waitFor(() => expect(nameField().value).toBe('Other request'));
}

describe('opening tabs', () => {
  it('opens each request in its own tab and focuses an open one instead of duplicating it', async () => {
    setup();
    await openTwo();
    expect(stripTabs()).toHaveLength(2);
    expect(stripTab(/List users/).getAttribute('aria-selected')).toBe('false');
    expect(stripTab(/Other request/).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(sidebarLink(/List users/));
    await waitFor(() => expect(nameField().value).toBe('List users'));
    expect(stripTabs()).toHaveLength(2);
    expect(stripTab(/List users/).getAttribute('aria-selected')).toBe('true');
  });

  it('gives every element on the page its own id, however many tabs are open', async () => {
    setup();
    await openTwo();
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it('moves between tabs with the arrow keys', async () => {
    setup();
    await openTwo();
    const current = stripTab(/Other request/);
    current.focus();
    fireEvent.keyDown(current, { key: 'ArrowLeft' });
    await waitFor(() => expect(nameField().value).toBe('List users'));
    expect(document.activeElement).toBe(stripTab(/List users/));
    fireEvent.keyDown(document.activeElement as Element, { key: 'End' });
    await waitFor(() => expect(nameField().value).toBe('Other request'));
  });
});

describe('what stays in each tab', () => {
  it('keeps unsaved edits when switching away and back, with no question asked', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    expect(within(active()).getByText(/Unsaved changes/)).toBeTruthy();

    fireEvent.click(sidebarLink(/Other request/));
    await waitFor(() => expect(nameField().value).toBe('Other request'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // The other tab says it has unsaved edits, in words for assistive technology.
    expect(stripTab(/List users/).textContent).toMatch(/has unsaved edits/);

    fireEvent.click(stripTab(/List users/));
    await waitFor(() => expect(nameField().value).toBe('Edited'));
    expect(within(active()).getByText(/Unsaved changes/)).toBeTruthy();
  });

  it('keeps the response of each tab', async () => {
    const result = {
      outcome: 'response',
      durationMs: 40,
      redirects: [],
      response: {
        statusCode: 200,
        statusText: 'OK',
        headers: [],
        contentType: 'text/plain',
        bodyText: 'hello from r1',
        bodyIsBinary: false,
        bodyTruncated: false,
        sizeBytes: 13,
        finalUrl: 'https://api.example.test/r1',
      },
    };
    setup({ [`POST ${WS}/executions`]: { body: { data: result } } });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.click(within(active()).getByRole('button', { name: 'Send' }));
    expect(await within(active()).findByText('200 OK')).toBeTruthy();

    fireEvent.click(sidebarLink(/Other request/));
    await waitFor(() => expect(nameField().value).toBe('Other request'));
    expect(within(active()).getByText('No response yet')).toBeTruthy();

    fireEvent.click(stripTab(/List users/));
    await waitFor(() => expect(nameField().value).toBe('List users'));
    expect(within(active()).getByText('200 OK')).toBeTruthy();
    expect(within(active()).getByLabelText('Response body').textContent).toBe('hello from r1');
  });

  it('keeps the selected configuration tab of each request', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.click(within(active()).getByRole('tab', { name: /Headers/ }));
    fireEvent.click(sidebarLink(/Other request/));
    await waitFor(() => expect(nameField().value).toBe('Other request'));
    expect(
      within(active())
        .getByRole('tab', { name: /Params/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
    fireEvent.click(stripTab(/List users/));
    await waitFor(() => expect(nameField().value).toBe('List users'));
    expect(
      within(active())
        .getByRole('tab', { name: /Headers/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('shares the environment choice between tabs', async () => {
    window.localStorage.removeItem('devapi.activeEnvironment.w1');
    setup({
      [`GET ${WS}/environments`]: {
        body: { data: [{ id: 'e1', name: 'Dev', variableCount: 0, updatedAt: '' }] },
      },
      [`GET ${WS}/environments/e1`]: {
        body: { data: { id: 'e1', name: 'Dev', variables: [], createdAt: '', updatedAt: '' } },
      },
    });
    await openTwo();
    const selects = () =>
      [...document.querySelectorAll('select[id$="req-env"]')] as HTMLSelectElement[];
    await waitFor(() => expect(selects()).toHaveLength(2));
    await within(active()).findByRole('option', { name: 'Dev' });

    const shown = within(active()).getByLabelText('Environment') as HTMLSelectElement;
    fireEvent.change(shown, { target: { value: 'e1' } });
    // The tab that is not showing follows, so it can never send with a different environment.
    await waitFor(() => expect(selects().map((s) => s.value)).toEqual(['e1', 'e1']));
    window.localStorage.removeItem('devapi.activeEnvironment.w1');
  });
});

describe('closing tabs', () => {
  it('closes a tab with no changes without asking, and shows the neighbour', async () => {
    setup();
    await openTwo();
    fireEvent.click(screen.getByRole('button', { name: 'Close Other request' }));
    await waitFor(() => expect(stripTabs()).toHaveLength(1));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(nameField().value).toBe('List users'));
  });

  it('asks Save, Discard or Cancel for a tab with changes, focusing Save first', async () => {
    const { calls } = setup();
    await openTwo();
    fireEvent.click(stripTab(/List users/));
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });

    fireEvent.click(screen.getByRole('button', { name: 'Close List users' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Unsaved changes' });
    expect(within(dialog).getByText(/Save changes to “List users” before closing/)).toBeTruthy();
    const save = within(dialog).getByRole('button', { name: 'Save' });
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(save);

    // Tab stays inside the dialog: from its last control (the cross) back to the first.
    const cross = within(dialog).getByRole('button', { name: 'Close' });
    cross.focus();
    fireEvent.keyDown(cross, { key: 'Tab' });
    expect(document.activeElement).toBe(cancel);

    // Cancel (or Escape) keeps the tab and the edits.
    fireEvent.click(cancel);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(nameField().value).toBe('Edited');
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('Escape in the question keeps the tab', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close List users' }));
    fireEvent.keyDown(await screen.findByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(stripTabs()).toHaveLength(1);
    expect(nameField().value).toBe('Edited');
  });

  it('Discard closes the tab and loses the edits', async () => {
    const { calls } = setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close List users' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard' }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('tablist', { name: 'Open requests' })).toBeNull(),
    );
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
    expect(await screen.findByRole('heading', { name: 'Personal workspace' })).toBeTruthy();
  });

  it('Save stores the changes, then closes the tab', async () => {
    const { calls, store } = setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close List users' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Save' }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('tablist', { name: 'Open requests' })).toBeNull(),
    );
    const patch = calls.find((c) => c.method === 'PATCH');
    expect(patch?.body).toEqual({ name: 'Edited' });
    expect(store.get('r1')?.name).toBe('Edited');
  });

  it('keeps the tab open and says why when saving fails', async () => {
    setup({
      [`PATCH ${WS}/requests/r1`]: apiError(422, 'VALIDATION_ERROR', 'The name is not allowed.'),
    });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close List users' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/name is not allowed/);
    expect(stripTabs()).toHaveLength(1);
    expect(nameField().value).toBe('Edited');
  });

  it('does not save from the close question when the request has a problem', async () => {
    const { calls } = setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^Close / }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/Fix the problems/);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('the limit of 8 tabs', () => {
  it('refuses a ninth tab with a message, closes nothing, and allows one after a close', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    for (const name of NAMES.slice(1, 8)) {
      fireEvent.click(sidebarLink(new RegExp(`^GET ${name}$|${name}`)));
      await waitFor(() => expect(nameField().value).toBe(name));
    }
    expect(stripTabs()).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'New request tab' })).toHaveProperty(
      'disabled',
      true,
    );

    fireEvent.click(sidebarLink(/Ninth/));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /already have 8 request tabs open/,
    );
    expect(stripTabs()).toHaveLength(8);
    expect(within(strip()).queryByRole('tab', { name: /Ninth/ })).toBeNull();

    // Closing one makes room, and the request that was waiting opens by itself.
    fireEvent.click(screen.getByRole('button', { name: 'Close Eighth' }));
    await waitFor(() => expect(nameField().value).toBe('Ninth'));
    expect(stripTabs()).toHaveLength(8);
    expect(within(strip()).queryByRole('tab', { name: /Eighth/ })).toBeNull();
    expect(screen.queryByText(/already have 8 request tabs open/)).toBeNull();
  });
});

describe('new request tabs', () => {
  const created = req('r-new', 'Brand new', { urlTemplate: 'https://api.example.test/new' });

  it('"+" opens an unsaved draft; the first Save asks where to put it', async () => {
    const { calls } = setup({
      [`POST ${WS}/requests`]: { status: 201, body: { data: created } },
      [`GET ${WS}/requests/r-new`]: { body: { data: created } },
    });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));

    fireEvent.click(screen.getByRole('button', { name: 'New request tab' }));
    await waitFor(() => expect(stripTabs()).toHaveLength(2));
    await waitFor(() => expect(nameField().value).toBe(''));
    expect(within(active()).getByText('Not saved yet')).toBeTruthy();

    fireEvent.change(nameField(), { target: { value: 'Brand new' } });
    fireEvent.change(within(active()).getByLabelText('URL'), {
      target: { value: 'https://api.example.test/new' },
    });
    // The tab takes the name as it is typed, and marks itself unsaved.
    expect(stripTab(/Brand new/).textContent).toMatch(/has unsaved edits/);

    fireEvent.click(within(active()).getByRole('button', { name: 'Create request' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save Brand new' });
    expect(within(dialog).getByLabelText('Folder')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === `${WS}/requests`)).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save here' }));

    await waitFor(() =>
      expect(
        calls.find((c) => c.method === 'POST' && c.path === `${WS}/requests`)?.body,
      ).toMatchObject({
        collectionId: 'c1',
        folderId: null,
        name: 'Brand new',
      }),
    );
    // The same tab becomes the saved request: still two tabs, no duplicate.
    await waitFor(() => expect(within(active()).getByText('Saved')).toBeTruthy());
    expect(stripTabs()).toHaveLength(2);
    expect(nameField().value).toBe('Brand new');
  });

  it('opens exactly one draft for a "new request" address, created where it points', async () => {
    const { calls } = setup({
      [`POST ${WS}/requests`]: { status: 201, body: { data: created } },
      [`GET ${WS}/requests/r-new`]: { body: { data: created } },
    });
    renderApp('/requests/new?collectionId=c1&folderId=f1');
    await waitFor(() => expect(stripTabs()).toHaveLength(1));
    await waitFor(() => expect(active()).not.toBeNull());
    fireEvent.change(nameField(), { target: { value: 'Brand new' } });
    fireEvent.click(within(active()).getByRole('button', { name: 'Create request' }));

    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.path === `${WS}/requests`)).toBe(true),
    );
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      collectionId: 'c1',
      folderId: 'f1',
    });
    await waitFor(() => expect(within(active()).getByText('Saved')).toBeTruthy());
    expect(stripTabs()).toHaveLength(1);
  });

  it('closing a draft that has content asks first, and a draft with no place cannot be saved from there', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.click(screen.getByRole('button', { name: 'New request tab' }));
    await waitFor(() => expect(stripTabs()).toHaveLength(2));
    fireEvent.change(nameField(), { target: { value: 'Half done' } });

    fireEvent.click(screen.getByRole('button', { name: 'Close Half done' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/Choose where to save/);
    expect(stripTabs()).toHaveLength(2);
  });
});

describe('what is kept in the browser', () => {
  it('holds only the ids of the open saved requests and the active one', async () => {
    setup();
    await openTwo();
    await waitFor(() => expect(window.localStorage.getItem(STORAGE)).not.toBeNull());
    const stored = JSON.parse(window.localStorage.getItem(STORAGE) as string);
    expect(stored).toEqual({ ids: ['r1', 'r2'], active: 'r2' });
    expect(Object.keys(stored).sort()).toEqual(['active', 'ids']);
  });

  it('never writes unsaved content, credentials or responses to any browser storage', async () => {
    const SECRET = 'TOPSECRET-TYPED-VALUE-42';
    setup({
      [`POST ${WS}/executions`]: {
        body: {
          data: {
            outcome: 'response',
            durationMs: 5,
            redirects: [],
            response: {
              statusCode: 200,
              statusText: 'OK',
              headers: [],
              contentType: 'text/plain',
              bodyText: 'RESPONSE-BODY-MARKER-77',
              bodyIsBinary: false,
              bodyTruncated: false,
              sizeBytes: 23,
              finalUrl: 'https://api.example.test/r1',
            },
          },
        },
      },
    });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));

    // Type a credential and a new name, and get a response: all of it exists only in memory.
    fireEvent.click(within(active()).getByRole('tab', { name: /^Auth/ }));
    fireEvent.click(within(active()).getByLabelText('Bearer token'));
    fireEvent.change(within(active()).getByLabelText('Token'), { target: { value: SECRET } });
    fireEvent.change(nameField(), { target: { value: 'Name-typed-but-unsaved' } });
    fireEvent.click(within(active()).getByRole('button', { name: 'Send' }));
    await within(active()).findByText('200 OK');
    fireEvent.click(screen.getByRole('button', { name: 'New request tab' }));
    await waitFor(() => expect(stripTabs()).toHaveLength(2));

    const dump = (storage: Storage) =>
      JSON.stringify(Object.fromEntries(Object.keys(storage).map((k) => [k, storage.getItem(k)])));
    for (const text of [dump(window.localStorage), dump(window.sessionStorage)]) {
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain('Name-typed-but-unsaved');
      expect(text).not.toContain('RESPONSE-BODY-MARKER-77');
      expect(text).not.toContain('Bearer');
    }
    expect(document.cookie).not.toContain(SECRET);
  });

  it('reopens the saved requests from their ids after a reload, but not unsaved edits', async () => {
    setup();
    await openTwo();
    fireEvent.click(stripTab(/List users/));
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Lost on reload' } });
    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(STORAGE) as string).active).toBe('r1'),
    );
    const kept = window.localStorage.getItem(STORAGE) as string;
    cleanup();

    // A "reload": everything in memory is gone; only the ids are still in storage.
    window.localStorage.setItem(STORAGE, kept);
    setup();
    renderApp('/requests/r2', { keepTabs: true });
    await waitFor(() => expect(stripTabs()).toHaveLength(2));
    await waitFor(() => expect(stripTab(/List users/)).toBeTruthy());
    fireEvent.click(stripTab(/List users/));
    await waitFor(() => expect(nameField().value).toBe('List users'));
  });

  it('ignores storage that is broken, hostile or too long', async () => {
    window.localStorage.setItem(
      STORAGE,
      '{"ids":["../../etc","<script>alert(1)</script>",5],"active":"x"}',
    );
    setup();
    renderApp('/requests/r1', { keepTabs: true });
    await waitFor(() => expect(nameField().value).toBe('List users'));
    expect(stripTabs()).toHaveLength(1);

    cleanup();
    window.localStorage.setItem(STORAGE, 'not json at all');
    setup();
    renderApp('/requests/r2', { keepTabs: true });
    await waitFor(() => expect(nameField().value).toBe('Other request'));
    expect(stripTabs()).toHaveLength(1);
  });
});

describe('leaving with unsaved changes', () => {
  it('asks before signing out, and signs out only when told to', async () => {
    const { calls } = setup({ 'POST /api/v1/auth/logout': { status: 204 } });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });

    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Unsaved changes' });
    expect(within(dialog).getByText('One request tab has unsaved changes.')).toBeTruthy();
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Stay signed in' }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stay signed in' }));
    expect(calls.some((c) => c.path === '/api/v1/auth/logout')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Sign out and discard',
      }),
    );
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/auth/logout')).toBe(true));
  });

  it('signs out without a question when nothing is unsaved', async () => {
    const { calls } = setup({ 'POST /api/v1/auth/logout': { status: 204 } });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/auth/logout')).toBe(true));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('makes the browser warn on reload or close only while something is unsaved', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));

    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(closing()).toBe(false);
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    await waitFor(() => expect(closing()).toBe(true));
    fireEvent.change(nameField(), { target: { value: 'List users' } });
    await waitFor(() => expect(closing()).toBe(false));
  });

  it('keeps edits in tabs when the user visits another page and comes back', async () => {
    setup({ [`GET ${WS}/history?limit=50`]: { body: { data: { items: [], nextCursor: null } } } });
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });

    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'History',
      }),
    );
    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fireEvent.click(sidebarLink(/Edited|List users/));
    await waitFor(() => expect(nameField().value).toBe('Edited'));
  });
});

describe('a request that goes away', () => {
  it('closes its tab when it is deleted from the sidebar', async () => {
    setup({ [`DELETE ${WS}/requests/r2`]: { status: 204 } });
    await openTwo();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Other request' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Confirm deleting Other request' })).getByRole(
        'button',
        {
          name: 'Delete',
        },
      ),
    );
    await waitFor(() => expect(stripTabs()).toHaveLength(1));
    expect(within(strip()).queryByRole('tab', { name: /Other request/ })).toBeNull();
  });

  it('offers to keep an edited tab as a new request when it was deleted elsewhere', async () => {
    const { store } = setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'My edits' } });

    // Someone else deletes it; the next refresh of the tab finds it gone.
    store.delete('r1');
    setup({ [`GET ${WS}/requests/r1`]: apiError(404, 'NOT_FOUND', 'Request not found.') });
    await act(async () => {
      window.dispatchEvent(new Event('visibilitychange'));
    });
    const banner = await screen.findByText('This request was deleted elsewhere.');
    expect(banner).toBeTruthy();
    expect(nameField().value).toBe('My edits');

    fireEvent.click(within(active()).getByRole('button', { name: 'Keep as a new request' }));
    await waitFor(() => expect(within(active()).getByText('Not saved yet')).toBeTruthy());
    // The content is not lost, and it is still one tab.
    expect(nameField().value).toBe('My edits');
    expect(stripTabs()).toHaveLength(1);
  });
});

describe('dashboard', () => {
  it('lists the open request tabs, so reopened tabs are easy to find', async () => {
    setup();
    await openTwo();
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Dashboard',
      }),
    );
    const section = await screen.findByRole('region', { name: 'Open requests' });
    const links = within(section).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/requests/r1',
      '/requests/r2',
    ]);
    expect(within(section).getByText('List users')).toBeTruthy();
    expect(within(section).queryByText('Unsaved changes')).toBeNull();
  });

  it('shows which tabs have unsaved changes', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.change(nameField(), { target: { value: 'Edited' } });
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Dashboard',
      }),
    );
    const section = await screen.findByRole('region', { name: 'Open requests' });
    expect(within(section).getByText('Unsaved changes')).toBeTruthy();
  });
});

describe('saving', () => {
  it('keeps the configuration tab the user was on (the editor is rebuilt after a save)', async () => {
    setup();
    renderApp('/requests/r1');
    await waitFor(() => expect(nameField().value).toBe('List users'));
    fireEvent.click(within(active()).getByRole('tab', { name: /Headers/ }));
    fireEvent.change(nameField(), { target: { value: 'Renamed' } });
    fireEvent.click(within(active()).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(within(active()).queryByText(/Unsaved changes/)).toBeNull());
    await waitFor(() => expect(nameField().value).toBe('Renamed'));
    expect(
      within(active())
        .getByRole('tab', { name: /Headers/ })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });
});
