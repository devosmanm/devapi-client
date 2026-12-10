import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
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
    description: null,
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
];

/** Menus render only while open, so the one open menu is the one that belongs to this row. */
function openMenuAndChoose(containerName: string, item: string) {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${containerName}` }));
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: item }));
}

describe('collections sidebar', () => {
  it('shows an empty state and creates the first collection', async () => {
    let collections: CollectionNode[] = [];
    const { calls } = mockApi({
      ...ME,
      [COLLECTIONS]: () => ({ body: { data: collections } }),
      [`POST ${WS}/collections`]: ({ body }) => {
        collections = [
          {
            id: 'c9',
            name: (body as { name: string }).name,
            description: null,
            sortOrder: 0,
            folders: [],
            requests: [],
          },
        ];
        return { status: 201, body: { data: collections[0] } };
      },
    });
    renderApp('/dashboard');

    expect(await screen.findByText('Create your first collection')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Collection name'), {
      target: { value: 'Billing API' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create collection' }));

    expect(await screen.findByRole('list', { name: 'Collections' })).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Collections' })).getByText('Billing API'),
    ).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ name: 'Billing API' });
  });

  it('renders collections, folders and requests with method labels', async () => {
    mockApi({ ...ME, [COLLECTIONS]: { body: { data: tree } } });
    renderApp('/dashboard');

    const list = await screen.findByRole('list', { name: 'Collections' });
    expect(within(list).getByText('Users API')).toBeTruthy();
    expect(within(list).getByText('Auth')).toBeTruthy();
    const link = within(list).getByRole('link', { name: /Refresh token/ });
    expect(link.getAttribute('href')).toBe('/requests/r2');
    expect(within(list).getByText('POST')).toBeTruthy();
  });

  it('collapses and expands a collection', async () => {
    mockApi({ ...ME, [COLLECTIONS]: { body: { data: tree } } });
    renderApp('/dashboard');
    await screen.findByText('List users');

    fireEvent.click(screen.getByRole('button', { name: 'Collapse Users API' }));
    expect(screen.queryByText('List users')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand Users API' }));
    expect(screen.getByText('List users')).toBeTruthy();
  });

  it('creates a folder inside a folder', async () => {
    const { calls } = mockApi({
      ...ME,
      [COLLECTIONS]: { body: { data: tree } },
      [`POST ${WS}/collections/c1/folders`]: { status: 201, body: { data: { id: 'f9' } } },
    });
    renderApp('/dashboard');
    await screen.findByText('Auth');

    openMenuAndChoose('Auth', 'New folder');
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Tokens' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create folder' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        name: 'Tokens',
        parentFolderId: 'f1',
      }),
    );
  });

  it('renames a folder', async () => {
    const { calls } = mockApi({
      ...ME,
      [COLLECTIONS]: { body: { data: tree } },
      [`PATCH ${WS}/folders/f1`]: { body: { data: { id: 'f1' } } },
    });
    renderApp('/dashboard');
    await screen.findByText('Auth');

    openMenuAndChoose('Auth', 'Rename');
    fireEvent.change(screen.getByLabelText('New name for Auth'), {
      target: { value: 'Authentication' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ name: 'Authentication' }),
    );
  });

  it('asks before deleting, and cancel deletes nothing', async () => {
    const { calls } = mockApi({
      ...ME,
      [COLLECTIONS]: { body: { data: tree } },
      [`DELETE ${WS}/collections/c1`]: { status: 204 },
    });
    renderApp('/dashboard');
    await screen.findByRole('list', { name: 'Collections' });

    openMenuAndChoose('Users API', 'Delete');
    const confirm = screen.getByRole('group', { name: 'Confirm deleting Users API' });
    expect(confirm.textContent).toMatch(/everything inside it/);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    openMenuAndChoose('Users API', 'Delete');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Confirm deleting Users API' })).getByRole(
        'button',
        { name: 'Delete' },
      ),
    );
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path.endsWith('/collections/c1'))).toBe(
        true,
      ),
    );
  });

  it('shows the server message when a limit is reached', async () => {
    mockApi({
      ...ME,
      [COLLECTIONS]: { body: { data: tree } },
      [`POST ${WS}/collections/c1/folders`]: apiError(
        422,
        'LIMIT_EXCEEDED',
        'Folders can be nested at most 5 levels deep.',
      ),
    });
    renderApp('/dashboard');
    await screen.findByText('Auth');

    openMenuAndChoose('Users API', 'New folder');
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Deep' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create folder' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/at most 5 levels/);
  });

  it('offers a retry when the tree cannot be loaded', async () => {
    let attempts = 0;
    mockApi({
      ...ME,
      [COLLECTIONS]: () =>
        ++attempts === 1
          ? apiError(500, 'INTERNAL_ERROR', 'Something went wrong.')
          : { body: { data: tree } },
    });
    renderApp('/dashboard');

    expect(await screen.findByText('Could not load your collections.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const list = await screen.findByRole('list', { name: 'Collections' });
    expect(within(list).getByText('Users API')).toBeTruthy();
  });
});
