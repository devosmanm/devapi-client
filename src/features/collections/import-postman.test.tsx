import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION, type MockReply } from '../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const WS = '/api/v1/workspaces/w1';
const COLLECTION = { info: { name: 'Shop' }, item: [] };

const imported = (extra: Record<string, unknown> = {}): MockReply => ({
  status: 201,
  body: {
    data: {
      collection: { id: 'c9', name: 'Shop' },
      folderCount: 1,
      requestCount: 3,
      variables: [],
      warnings: [],
      ...extra,
    },
  },
});

async function openDialog(reply: MockReply = imported()) {
  const mocks = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/collections`]: { body: { data: [] } },
    [`POST ${WS}/imports/postman`]: reply,
  });
  renderApp('/dashboard');
  fireEvent.click(await screen.findByRole('button', { name: 'New' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Import from Postman…' }));
  const dialog = await screen.findByRole('dialog', { name: 'Import from Postman' });
  return { ...mocks, dialog: within(dialog) };
}

type Dialog = ReturnType<typeof within>;
const choose = (dialog: Dialog, file: File) =>
  fireEvent.change(dialog.getByLabelText('Collection file'), { target: { files: [file] } });
const jsonFile = (value: unknown, name = 'shop.postman_collection.json') =>
  new File([typeof value === 'string' ? value : JSON.stringify(value)], name, {
    type: 'application/json',
  });
const importButton = (dialog: Dialog) =>
  dialog.getByRole('button', { name: 'Import' }) as HTMLButtonElement;
async function importFile(dialog: Dialog, file = jsonFile(COLLECTION)) {
  choose(dialog, file);
  await waitFor(() => expect(importButton(dialog).disabled).toBe(false));
  fireEvent.click(importButton(dialog));
}

describe('Import from Postman', () => {
  it('waits for a file before anything can be sent', async () => {
    const { dialog, calls } = await openDialog();
    expect(importButton(dialog).disabled).toBe(true);
    expect(dialog.getByText(/Scripts in the file are not run/)).toBeTruthy();
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });

  it('sends the chosen file once and says what was created', async () => {
    const { dialog, calls } = await openDialog();
    await importFile(dialog);

    const status = await dialog.findByRole('status');
    expect(status.textContent).toMatch(/Imported Shop: 3 requests in 1 folder\./);
    const posts = calls.filter((c) => c.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({ collection: COLLECTION });
    // The sidebar is reloaded so the new collection appears.
    const treeLoads = calls.filter((c) => c.path === `${WS}/collections`);
    expect(treeLoads.length).toBeGreaterThan(1);
  });

  it('lists the variables to create and what could not be carried over', async () => {
    const { dialog } = await openDialog(
      imported({
        variables: ['baseUrl', 'token'],
        warnings: ['Scripts (pre-request and tests) were not imported or run'],
      }),
    );
    await importFile(dialog);

    const variables = await dialog.findByRole('list', { name: 'Variables used' });
    expect(
      within(variables)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['baseUrl', 'token']);
    expect(dialog.getByRole('list', { name: 'Notes about the import' }).textContent).toMatch(
      /not imported or run/,
    );
    expect(dialog.getByRole('link', { name: 'Environments' })).toBeTruthy();
  });

  it('can open the new collection, closing the dialog', async () => {
    const { dialog } = await openDialog();
    await importFile(dialog);
    fireEvent.click(await dialog.findByRole('button', { name: 'Open collection' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each([
    ['text that is not JSON', jsonFile('openapi: 3.1.0', 'api.yaml'), /api\.yaml is not a Postman/],
    ['a JSON list', jsonFile([1, 2], 'list.json'), /list\.json is not a Postman/],
    [
      'a file over 5 MB',
      jsonFile(' '.repeat(5 * 1024 * 1024 + 1), 'big.json'),
      /larger than the 5 MB limit/,
    ],
  ])('refuses %s without sending it', async (_label, file, message) => {
    const { dialog, calls } = await openDialog();
    choose(dialog, file);
    expect((await dialog.findByRole('alert')).textContent).toMatch(message);
    expect(importButton(dialog).disabled).toBe(true);
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });

  it('shows the server’s reason and stays open to try another file', async () => {
    const { dialog } = await openDialog(
      apiError(422, 'LIMIT_EXCEEDED', 'A workspace can have at most 50 collections.'),
    );
    await importFile(dialog);
    expect((await dialog.findByRole('alert')).textContent).toMatch(/at most 50 collections/);
    // Choosing again clears the old message.
    choose(dialog, jsonFile(COLLECTION, 'other.json'));
    await waitFor(() => expect(dialog.queryByRole('alert')).toBeNull());
  });
});
