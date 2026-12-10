import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import type { CollectionNode } from './types';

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
    requests: [
      { id: 'r1', name: 'List users', method: 'GET', sortOrder: 0 },
      { id: 'r3', name: 'Create user', method: 'POST', sortOrder: 1 },
    ],
    folders: [
      {
        id: 'f1',
        name: 'Auth',
        sortOrder: 0,
        requests: [{ id: 'r2', name: 'Login', method: 'POST', sortOrder: 0 }],
        folders: [{ id: 'f3', name: 'Tokens', sortOrder: 0, folders: [], requests: [] }],
      },
      { id: 'f2', name: 'Billing', sortOrder: 1, folders: [], requests: [] },
    ],
  },
  {
    id: 'c2',
    name: 'Other',
    description: null,
    sortOrder: 1,
    requests: [],
    folders: [{ id: 'f9', name: 'Misc', sortOrder: 0, folders: [], requests: [] }],
  },
];

const setup = (extra = {}) =>
  mockApi({ ...ME, [`GET ${WS}/collections`]: { body: { data: tree } }, ...extra });

const sidebarTree = () => screen.findByRole('list', { name: 'Collections' });
const puts = (calls: { method: string; path: string; body?: unknown }[]) =>
  calls.filter((c) => c.method === 'PUT').map((c) => ({ path: c.path, body: c.body }));
const patches = (calls: { method: string; path: string; body: unknown }[]) =>
  calls.filter((c) => c.method === 'PATCH').map((c) => ({ path: c.path, body: c.body }));

async function openMenu(name: string, item: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: item }));
}

describe('moving a request', () => {
  it('moves it into a folder of the same collection', async () => {
    const { calls } = setup({ [`PATCH ${WS}/requests/r1`]: { body: { data: { id: 'r1' } } } });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('List users', 'Move…');

    const dialog = screen.getByRole('dialog', { name: 'Move List users' });
    expect((within(dialog).getByLabelText('Collection') as HTMLSelectElement).value).toBe('c1');
    expect(within(dialog).getByRole('button', { name: 'Move here' })).toHaveProperty(
      'disabled',
      true,
    );
    const folder = within(dialog).getByLabelText('Folder') as HTMLSelectElement;
    expect(
      within(folder)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Collection root (no folder)', 'Auth', 'Auth / Tokens', 'Billing']);

    fireEvent.change(folder, { target: { value: 'f2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));

    await waitFor(() =>
      expect(patches(calls)).toEqual([
        { path: `${WS}/requests/r1`, body: { collectionId: 'c1', folderId: 'f2' } },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('moves it to the root of another collection', async () => {
    const { calls } = setup({ [`PATCH ${WS}/requests/r2`]: { body: { data: { id: 'r2' } } } });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('Login', 'Move…');

    const dialog = screen.getByRole('dialog', { name: 'Move Login' });
    fireEvent.change(within(dialog).getByLabelText('Collection'), { target: { value: 'c2' } });
    // Changing the collection resets the folder to the collection root and lists its own folders.
    const folder = within(dialog).getByLabelText('Folder') as HTMLSelectElement;
    expect(folder.value).toBe('');
    expect(
      within(folder)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Collection root (no folder)', 'Misc']);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));

    await waitFor(() =>
      expect(patches(calls)).toEqual([
        { path: `${WS}/requests/r2`, body: { collectionId: 'c2', folderId: null } },
      ]),
    );
  });

  it('shows the server refusal and keeps the dialog open', async () => {
    setup({
      [`PATCH ${WS}/requests/r1`]: apiError(
        422,
        'VALIDATION_ERROR',
        'A collection can have at most 500 requests.',
      ),
    });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('List users', 'Move…');
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Collection'), { target: { value: 'c2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));

    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/at most 500 requests/);
    expect(screen.getByRole('dialog', { name: 'Move List users' })).toBeTruthy();
  });

  it('closes with Cancel or Escape and changes nothing', async () => {
    const { calls } = setup();
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('List users', 'Move…');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await openMenu('List users', 'Move…');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(patches(calls)).toEqual([]);
  });
});

describe('moving a folder', () => {
  it('stays inside its own collection and never offers itself or its subfolders', async () => {
    const { calls } = setup({ [`PATCH ${WS}/folders/f1`]: { body: { data: { id: 'f1' } } } });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('Auth', 'Move…');

    const dialog = screen.getByRole('dialog', { name: 'Move Auth' });
    const collection = within(dialog).getByLabelText('Collection') as HTMLSelectElement;
    expect(collection.disabled).toBe(true);
    expect(within(dialog).getByText(/only be moved within its own collection/)).toBeTruthy();

    const folder = within(dialog).getByLabelText('Inside folder') as HTMLSelectElement;
    // Not "Auth" itself, and not "Auth / Tokens" which is inside it.
    expect(
      within(folder)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Collection root (no folder)', 'Billing']);

    fireEvent.change(folder, { target: { value: 'f2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));
    await waitFor(() =>
      expect(patches(calls)).toEqual([
        { path: `${WS}/folders/f1`, body: { parentFolderId: 'f2' } },
      ]),
    );
  });

  it('moves a nested folder to the collection root', async () => {
    const { calls } = setup({ [`PATCH ${WS}/folders/f3`]: { body: { data: { id: 'f3' } } } });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('Tokens', 'Move…');
    const dialog = screen.getByRole('dialog', { name: 'Move Tokens' });
    // It currently sits in "Auth", so the dialog starts there and "Move here" is off.
    expect((within(dialog).getByLabelText('Inside folder') as HTMLSelectElement).value).toBe('f1');
    fireEvent.change(within(dialog).getByLabelText('Inside folder'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));
    await waitFor(() =>
      expect(patches(calls)).toEqual([
        { path: `${WS}/folders/f3`, body: { parentFolderId: null } },
      ]),
    );
  });

  it('is not offered for a collection', async () => {
    setup();
    renderApp('/dashboard');
    await sidebarTree();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Users API' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: /Move/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: 'Rename' })).toBeTruthy();
  });
});

describe('moving up and down', () => {
  it('sets the new order of the requests with one call', async () => {
    const { calls } = setup({
      [`PUT ${WS}/requests/order`]: { body: { data: { ids: ['r3', 'r1'] } } },
    });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('List users', 'Move down');

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    // One call names every request in that place, in the new order; nothing is saved one by one.
    expect(puts(calls)).toEqual([
      {
        path: `${WS}/requests/order`,
        body: { collectionId: 'c1', folderId: null, ids: ['r3', 'r1'] },
      },
    ]);
    expect(patches(calls)).toEqual([]);
  });

  it('disables Move up for the first item and Move down for the last', async () => {
    setup();
    renderApp('/dashboard');
    await sidebarTree();
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for List users' }));
    expect(screen.getByRole('menuitem', { name: 'Move up' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('menuitem', { name: 'Move down' })).toHaveProperty('disabled', false);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Create user' }));
    expect(screen.getByRole('menuitem', { name: 'Move down' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('menuitem', { name: 'Move up' })).toHaveProperty('disabled', false);
  });

  it('reorders folders the same way', async () => {
    const { calls } = setup({
      [`PUT ${WS}/folders/order`]: { body: { data: { ids: ['f2', 'f1'] } } },
    });
    renderApp('/dashboard');
    await sidebarTree();
    await openMenu('Billing', 'Move up');

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)).toEqual([
      {
        path: `${WS}/folders/order`,
        body: { collectionId: 'c1', parentFolderId: null, ids: ['f2', 'f1'] },
      },
    ]);
    expect(patches(calls)).toEqual([]);
  });

  it('says so, and reloads the tree, when a step fails', async () => {
    const { calls } = setup({
      [`PUT ${WS}/folders/order`]: apiError(500, 'INTERNAL', 'Something went wrong.'),
    });
    renderApp('/dashboard');
    await sidebarTree();
    const loadsBefore = calls.filter((c) => c.path === `${WS}/collections`).length;
    await openMenu('Billing', 'Move up');
    expect((await screen.findAllByRole('alert'))[0]?.textContent).toMatch(
      /Could not change the order/,
    );
    await waitFor(() =>
      expect(calls.filter((c) => c.path === `${WS}/collections`).length).toBeGreaterThan(
        loadsBefore,
      ),
    );
  });
});

describe('moving the request that is open in the editor', () => {
  const request = (over: object = {}) => ({
    id: 'r1',
    collectionId: 'c1',
    folderId: null,
    name: 'List users',
    method: 'GET',
    urlTemplate: 'https://api.example.test/users',
    description: null,
    config: { queryParams: [], headers: [], body: { type: 'none' } },
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  });

  it('keeps unsaved edits, and updates the breadcrumb', async () => {
    let current = request();
    const { calls } = setup({
      [`GET ${WS}/requests/r1`]: () => ({ body: { data: current } }),
      [`PATCH ${WS}/requests/r1`]: ({ body }: { body: unknown }) => {
        // The server changes the location and bumps updatedAt, but not the content.
        current = request({ ...(body as object), updatedAt: '2026-02-02T00:00:00.000Z' });
        return { body: { data: current } };
      },
    });
    renderApp('/requests/r1');
    const name = (await screen.findByLabelText('Name')) as HTMLInputElement;
    fireEvent.change(name, { target: { value: 'Edited but not saved' } });
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move…' }));
    const dialog = screen.getByRole('dialog', { name: 'Move List users' });
    fireEvent.change(within(dialog).getByLabelText('Folder'), { target: { value: 'f2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move here' }));

    await waitFor(() =>
      expect(patches(calls)).toEqual([
        { path: `${WS}/requests/r1`, body: { collectionId: 'c1', folderId: 'f2' } },
      ]),
    );
    // The request was reloaded with its new location, and the editor was not reset.
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    await waitFor(() => expect(within(crumbs).getByText('Billing')).toBeTruthy());
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Edited but not saved');
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();
  });
});
