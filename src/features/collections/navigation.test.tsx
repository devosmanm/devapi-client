import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, SESSION } from '../../test/render-app';
import type { CollectionNode } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };
const COLLECTIONS = 'GET /api/v1/workspaces/w1/collections';
const WS = '/api/v1/workspaces/w1';

const tree: CollectionNode[] = [
  {
    id: 'c1',
    name: 'Users API',
    description: 'Everything about users',
    sortOrder: 0,
    folders: [
      {
        id: 'f1',
        name: 'Auth',
        sortOrder: 0,
        folders: [],
        requests: [{ id: 'r2', name: 'Refresh token', method: 'POST', sortOrder: 0 }],
      },
    ],
    requests: [{ id: 'r1', name: 'List users', method: 'GET', sortOrder: 0 }],
  },
  { id: 'c2', name: 'Empty one', description: null, sortOrder: 1, folders: [], requests: [] },
];

const withTree = (extra = {}) =>
  mockApi({ ...ME, [COLLECTIONS]: { body: { data: tree } }, ...extra });
const sidebarTree = () => screen.findByRole('list', { name: 'Collections' });

describe('collection and folder pages', () => {
  it('shows a collection with its folders and requests, and creates at the root', async () => {
    withTree();
    renderApp('/collections/c1');

    expect(await screen.findByRole('heading', { name: 'Users API', level: 1 })).toBeTruthy();
    expect(screen.getByText('Everything about users')).toBeTruthy();
    expect(screen.getByText('2 requests · 1 folder')).toBeTruthy();

    const folders = screen.getByRole('region', { name: 'Folders' });
    expect(within(folders).getByRole('link', { name: /Auth/ }).getAttribute('href')).toBe(
      '/folders/f1',
    );
    const requests = screen.getByRole('region', { name: 'Requests' });
    expect(within(requests).getByRole('link', { name: /List users/ })).toBeTruthy();

    // A request can be created at the collection root: no folder is involved.
    const create = screen.getByRole('link', { name: 'New request' });
    expect(create.getAttribute('href')).toBe('/requests/new?collectionId=c1');
  });

  it('shows an empty collection with a clear first action', async () => {
    withTree();
    renderApp('/collections/c2');

    expect(await screen.findByText('Nothing here yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Create request' }).getAttribute('href')).toBe(
      '/requests/new?collectionId=c2',
    );
    expect(screen.getByRole('button', { name: 'New folder' })).toBeTruthy();
  });

  it('shows a folder with a breadcrumb and creates requests inside it', async () => {
    withTree();
    renderApp('/folders/f1');

    expect(await screen.findByRole('heading', { name: 'Auth', level: 1 })).toBeTruthy();
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Users API' }).getAttribute('href')).toBe(
      '/collections/c1',
    );
    expect(screen.getByRole('link', { name: 'New request' }).getAttribute('href')).toBe(
      '/requests/new?collectionId=c1&folderId=f1',
    );
  });

  it('creates a folder from a collection page', async () => {
    const { calls } = withTree({
      [`POST ${WS}/collections/c2/folders`]: { status: 201, body: { data: { id: 'f9' } } },
    });
    renderApp('/collections/c2');

    fireEvent.click(await screen.findByRole('button', { name: 'New folder' }));
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Billing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create folder' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        name: 'Billing',
        parentFolderId: null,
      }),
    );
  });

  it('says so when the collection does not exist', async () => {
    withTree();
    renderApp('/collections/missing');
    expect((await screen.findByRole('alert')).textContent).toMatch(/no longer exists/);
  });
});

describe('sidebar: New menu, icons and drawer', () => {
  it('has no search box of its own: searching is done from the top bar', async () => {
    withTree();
    renderApp('/dashboard');
    const list = await sidebarTree();
    expect(within(list).getByText('List users')).toBeTruthy();
    expect(screen.queryByLabelText('Search collections and requests')).toBeNull();
    // The one search box is in the top bar.
    expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
  });

  it('offers New folder only where there is a place for it', async () => {
    withTree();
    renderApp('/dashboard');
    await sidebarTree();
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const menu = screen.getByRole('menu', { name: 'New' });
    expect(within(menu).getByRole('menuitem', { name: 'New collection' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'New request' })).toBeTruthy();
    expect(within(menu).queryByRole('menuitem', { name: /New folder/ })).toBeNull();
    cleanup();

    renderApp('/folders/f1');
    await sidebarTree();
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    expect(screen.getByRole('menuitem', { name: 'New folder in Auth' })).toBeTruthy();
  });

  it('moves with the arrow keys and closes on Escape, returning focus to the button', async () => {
    withTree();
    renderApp('/folders/f1');
    await sidebarTree();
    const button = screen.getByRole('button', { name: 'New' });
    button.focus();
    fireEvent.keyDown(button, { key: 'ArrowDown' });

    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'End' });
    expect(document.activeElement).toBe(items[items.length - 1]);

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('gives each main link its own icon, and marks the open page', async () => {
    withTree();
    renderApp('/dashboard');
    await sidebarTree();
    const main = within(screen.getByRole('navigation', { name: 'Main' }));
    // Documentation is not published yet on this branch.
    expect(main.queryByRole('link', { name: 'Documentation' })).toBeNull();
    for (const name of ['Dashboard', 'Environments', 'History', 'Settings']) {
      expect(main.getByRole('link', { name }).querySelector('svg')).toBeTruthy();
    }
    // The open page is coloured (icon and word), the others are not.
    const open = main.getByRole('link', { name: 'Dashboard' });
    expect(open.getAttribute('aria-current')).toBe('page');
    expect(open.className).toContain('text-brand-700');
    expect(open.querySelector('svg')?.getAttribute('class')).toContain('text-brand-600');
    const other = main.getByRole('link', { name: 'History' });
    expect(other.getAttribute('aria-current')).toBeNull();
    expect(other.querySelector('svg')?.getAttribute('class')).toContain('text-fg-muted');
  });

  it('has a + beside the workspace name that opens the New menu, and no big New button', async () => {
    withTree();
    renderApp('/dashboard');
    await sidebarTree();
    const plus = screen.getByRole('button', { name: 'New' });
    // An icon-only button (no "New" word, no filled button) on the same row as the workspace name.
    expect(plus.textContent).toBe('');
    expect(plus.querySelector('svg')).toBeTruthy();
    expect(plus.className).not.toContain('btn-primary');
    expect(plus.parentElement?.parentElement?.textContent).toContain('Personal workspace');
    expect(plus.getAttribute('title')).toBe('New collection, request or folder');
    fireEvent.click(plus);
    expect(
      within(screen.getByRole('menu', { name: 'New' })).getByRole('menuitem', {
        name: 'New collection',
      }),
    ).toBeTruthy();
  });

  it('starts a new collection from the folded strip by opening the sidebar with the form', async () => {
    withTree();
    renderApp('/dashboard');
    await sidebarTree();
    fireEvent.click(screen.getByRole('button', { name: 'Hide sidebar' }));
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const menu = within(screen.getByRole('menu', { name: 'New' }));
    // The strip has no folder context, so it offers only what needs none.
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'New collection',
      'New request',
      'Import from cURL…',
      'Import from Postman…',
    ]);
    fireEvent.click(menu.getByRole('menuitem', { name: 'New collection' }));
    // The sidebar is open again, with the name field already showing.
    expect(await sidebarTree()).toBeTruthy();
    expect(await screen.findByLabelText(/collection name/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide sidebar' })).toBeTruthy();
  });

  it('shows the sidebar toggle as a frame with a divider, not as three lines', async () => {
    withTree();
    renderApp('/dashboard');
    await sidebarTree();
    const toggle = screen.getByRole('button', { name: 'Hide sidebar' });
    expect(toggle.textContent).toBe('');
    expect(toggle.querySelector('svg rect')).toBeTruthy();
  });

  it('folds to a narrow strip of icons and opens again', async () => {
    withTree();
    renderApp('/dashboard');
    await sidebarTree();
    const toggle = screen.getByRole('button', { name: 'Hide sidebar' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);

    // The collections are gone, but the round + and the icon links stay, named and with a tooltip.
    expect(screen.queryByRole('list', { name: 'Collections' })).toBeNull();
    expect(screen.getByRole('button', { name: 'New' }).querySelector('svg')).toBeTruthy();
    const main = within(screen.getByRole('navigation', { name: 'Main' }));
    const history = main.getByRole('link', { name: 'History' });
    expect(history.getAttribute('title')).toBe('History');
    expect(history.querySelector('svg')).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Sidebar' }).className).toContain('w-14');
    expect(screen.getByRole('button', { name: 'Show sidebar' }).getAttribute('aria-expanded')).toBe(
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show sidebar' }));
    expect(await sidebarTree()).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Sidebar' }).className).toContain('w-56');
  });
});

describe('new request without a place', () => {
  it('lets the user pick a collection and a folder, or the collection root', async () => {
    withTree({
      [`GET ${WS}/environments`]: { body: { data: [] } },
    });
    renderApp('/requests/new');

    const collection = (await screen.findByLabelText('Collection')) as HTMLSelectElement;
    const folder = screen.getByLabelText('Folder') as HTMLSelectElement;
    expect(folder.disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveProperty('disabled', true);

    fireEvent.change(collection, { target: { value: 'c1' } });
    expect(folder.disabled).toBe(false);
    // The collection root is the default: no folder is required.
    expect(folder.value).toBe('');
    expect(within(folder).getByRole('option', { name: 'Auth' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByLabelText('Name')).toBeTruthy();
  });
});

describe('request menu in the sidebar', () => {
  it('asks before deleting a request, and deletes it on confirmation', async () => {
    const { calls } = withTree({ [`DELETE ${WS}/requests/r1`]: { status: 204 } });
    renderApp('/dashboard');
    await sidebarTree();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for List users' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const confirm = screen.getByRole('group', { name: 'Confirm deleting List users' });
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path === `${WS}/requests/r1`)).toBe(true),
    );
  });

  it('duplicates a request', async () => {
    const copy = { id: 'r9', name: 'List users (copy)', collectionId: 'c1' };
    const { calls } = withTree({
      [`POST ${WS}/requests/r1/duplicate`]: { status: 201, body: { data: copy } },
    });
    renderApp('/dashboard');
    await sidebarTree();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for List users' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/r1/duplicate'))).toBe(true),
    );
  });
});
