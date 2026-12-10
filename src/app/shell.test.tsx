import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CollectionNode } from '../features/collections';
import { mockApi, renderApp, SESSION } from '../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

const tree: CollectionNode[] = [
  {
    id: 'c1',
    name: 'Users API',
    description: null,
    sortOrder: 0,
    requests: [{ id: 'r1', name: 'List users', method: 'GET', sortOrder: 0 }],
    folders: [
      {
        id: 'f1',
        name: 'Auth',
        sortOrder: 0,
        folders: [],
        requests: [{ id: 'r2', name: 'Refresh token', method: 'POST', sortOrder: 0 }],
      },
    ],
  },
];

const request = (id: string, name: string) => ({
  id,
  collectionId: 'c1',
  folderId: null,
  name,
  method: 'GET',
  urlTemplate: 'https://api.example.test/x',
  description: null,
  config: { queryParams: [], headers: [], body: { type: 'none' } },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const setup = (extra = {}) =>
  mockApi({
    ...ME,
    [`GET ${WS}/collections`]: { body: { data: tree } },
    [`GET ${WS}/requests/r1`]: { body: { data: request('r1', 'List users') } },
    [`GET ${WS}/requests/r2`]: { body: { data: request('r2', 'Refresh token') } },
    ...extra,
  });

const pressCtrlK = () => fireEvent.keyDown(document, { key: 'k', ctrlKey: true });

describe('global search (Ctrl+K)', () => {
  it('opens with Ctrl+K, finds a request, and opens it with the keyboard', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });

    pressCtrlK();
    const dialog = await screen.findByRole('dialog', { name: 'Search' });
    const input = within(dialog).getByRole('combobox', { name: 'Search requests and collections' });
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'refresh' } });
    const option = within(dialog).getByRole('option', { name: /Refresh token/ });
    expect(option.getAttribute('aria-selected')).toBe('true');
    expect(option.textContent).toContain('Users API / Auth');
    expect(input.getAttribute('aria-activedescendant')).toBe(option.id);

    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe(
      'Refresh token',
    );
  });

  it('moves the highlight with the arrow keys and opens the highlighted result', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });

    pressCtrlK();
    const input = await screen.findByRole('combobox');
    fireEvent.change(input, { target: { value: 'users' } });
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options[0]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(options[1]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'ArrowUp' }); // wraps to the last
    expect(options[options.length - 1]?.getAttribute('aria-selected')).toBe('true');
  });

  it('says when nothing matches, and closes on Escape', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });

    fireEvent.click(screen.getByRole('button', { name: 'Open search' }));
    const input = await screen.findByRole('combobox');
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText(/No matches for “zzz”/)).toBeTruthy();

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('scrolling', () => {
  // Screen-reader-only text is position: absolute. If the scrolling area is not positioned, that text
  // is placed against the whole document and the page scrolls far past the footer (found in Chrome:
  // 2360px of document in an 860px window). jsdom has no layout, so this guards the rule itself.
  it('keeps the scrolling content area and the sidebar as the place absolute text sits in', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });
    expect(document.getElementById('main-content')?.className).toMatch(/\brelative\b/);
    // On a wide screen the sidebar is in the page flow and is positioned too.
    expect(document.getElementById('app-sidebar')?.className).toMatch(/\brelative\b/);
  });
});

describe('footer connection status', () => {
  it('shows that the API is reachable', async () => {
    setup();
    renderApp('/dashboard');
    expect(await screen.findByText('Connected to API')).toBeTruthy();
  });

  it('holds the connection status and nothing else (docs/design.md section 25)', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByText('Connected to API');
    const footer = screen.getByRole('contentinfo');
    expect(footer.textContent).toBe('Connected to API');
    expect(screen.queryByText(/Ctrl+Enter send/)).toBeNull();
  });

  it('says in words when the database is down, and offers a way to check again', async () => {
    setup({
      'GET /api/v1/health/ready': { status: 503, body: { data: { status: 'unavailable' } } },
    });
    renderApp('/dashboard');
    expect(await screen.findByText('API reachable, database unavailable')).toBeTruthy();
    expect(screen.queryByText('Connected to API')).toBeNull();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });
});

describe('account menu and settings', () => {
  it('opens Settings from the account menu and shows real account and workspace details', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });

    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Settings' }));

    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeTruthy();
    const account = screen.getByRole('region', { name: 'Account' });
    expect(within(account).getByText('dev@example.test')).toBeTruthy();
    const workspace = screen.getByRole('region', { name: 'Workspace' });
    expect((within(workspace).getByLabelText('Workspace name') as HTMLInputElement).value).toBe(
      'Personal workspace',
    );
    expect(within(workspace).getByText('Owner')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Keyboard shortcuts' })).toBeTruthy();
  });

  it('is reachable from the sidebar and signs out from there too', async () => {
    const { calls } = setup({ 'POST /api/v1/auth/logout': { status: 204 } });
    renderApp('/settings');
    await screen.findByRole('heading', { name: 'Settings', level: 1 });
    expect(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Settings',
      }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign out of this device' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.path === '/api/v1/auth/logout')).toBe(true),
    );
  });
});

describe('search dialog', () => {
  it('closes with Escape even when focus is not inside it', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });
    pressCtrlK();
    await screen.findByRole('dialog', { name: 'Search' });
    // Focus has left the dialog (as after clicking its background or a result's text).
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes when the area outside it is clicked, but not when the dialog itself is clicked', async () => {
    setup();
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });
    pressCtrlK();
    const dialog = await screen.findByRole('dialog', { name: 'Search' });

    fireEvent.mouseDown(dialog);
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeTruthy();

    fireEvent.mouseDown(dialog.parentElement as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
