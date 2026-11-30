import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import type { CollectionNode } from '../collections';
import type { SavedRequest } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };
const WS = '/api/v1/workspaces/w1';

const saved: SavedRequest = {
  id: 'r1',
  collectionId: 'c1',
  folderId: null,
  name: 'List users',
  method: 'GET',
  urlTemplate: '{{baseUrl}}/users',
  description: 'Returns all users',
  config: {
    queryParams: [{ key: 'page', value: '1', enabled: true }],
    headers: [{ key: 'Accept', value: 'application/json', enabled: true }],
    body: { type: 'none' },
  },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tree: CollectionNode[] = [
  {
    id: 'c1',
    name: 'Users API',
    description: null,
    sortOrder: 0,
    folders: [],
    requests: [
      { id: 'r1', name: 'List users', method: 'GET', sortOrder: 0 },
      { id: 'r9', name: 'Other request', method: 'POST', sortOrder: 1 },
    ],
  },
];

/** A fake API where PATCH updates the stored request, like the real server does. */
function editableRequest(start: SavedRequest = saved) {
  let current = start;
  const mocks = mockApi({
    ...ME,
    'GET /api/v1/workspaces/w1/collections': { body: { data: tree } },
    [`GET ${WS}/requests/r1`]: () => ({ body: { data: current } }),
    [`PATCH ${WS}/requests/r1`]: ({ body }) => {
      current = { ...current, ...(body as object), updatedAt: '2026-02-02T00:00:00.000Z' };
      return { body: { data: current } };
    },
    [`GET ${WS}/requests/r9`]: {
      body: { data: { ...saved, id: 'r9', name: 'Other request', method: 'POST' } },
    },
  });
  return mocks;
}

const openTab = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }));
const saveButton = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
const patchBody = (calls: { method: string; body: unknown }[]) =>
  calls.find((c) => c.method === 'PATCH')?.body as Record<string, unknown> | undefined;

describe('request editor: create, reopen, edit', () => {
  it('creates a request, sends the full configuration, then shows it without a prompt', async () => {
    const { calls } = mockApi({
      ...ME,
      [`POST ${WS}/requests`]: { status: 201, body: { data: saved } },
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
    });
    renderApp('/requests/new?collectionId=c1&folderId=f1');

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'List users' } });
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'POST' } });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: '{{baseUrl}}/users' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create request' }));

    expect(await screen.findByRole('heading', { name: 'Request' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      collectionId: 'c1',
      folderId: 'f1',
      name: 'List users',
      method: 'POST',
      urlTemplate: '{{baseUrl}}/users',
      config: { queryParams: [], headers: [], body: { type: 'none' } },
    });
  });

  it('asks for a collection when none was chosen', async () => {
    mockApi({ ...ME });
    renderApp('/requests/new');
    expect(await screen.findByText(/Choose a collection first/)).toBeTruthy();
  });

  it('reopens a saved request with every saved setting', async () => {
    editableRequest();
    renderApp('/requests/r1');

    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('List users');
    expect((screen.getByLabelText('URL') as HTMLInputElement).value).toBe('{{baseUrl}}/users');
    expect((screen.getByLabelText('Method') as HTMLSelectElement).value).toBe('GET');
    expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe(
      'Returns all users',
    );
    expect((screen.getByLabelText('Parameter name 1') as HTMLInputElement).value).toBe('page');
    openTab(/Headers/);
    expect((screen.getByLabelText('Header value 1') as HTMLInputElement).value).toBe(
      'application/json',
    );
  });

  it('flags unsaved changes, saves only what changed, then clears the flag', async () => {
    const { calls } = editableRequest();
    renderApp('/requests/r1');

    await screen.findByLabelText('Name');
    expect(saveButton().disabled).toBe(true);
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'List all users' } });
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();
    expect(saveButton().disabled).toBe(false);

    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.queryByText(/Unsaved changes/)).toBeNull());
    expect(patchBody(calls)).toEqual({ name: 'List all users' });
  });

  it('starts with no environment selected', async () => {
    editableRequest();
    renderApp('/requests/r1');
    const env = (await screen.findByLabelText('Environment')) as HTMLSelectElement;
    expect(env.value).toBe('');
    expect(within(env).getByRole('option', { name: 'Set environment' })).toBeTruthy();
  });
});

describe('request editor: params and headers', () => {
  it('adds a parameter, switches it off, and saves it without losing it', async () => {
    const { calls } = editableRequest({ ...saved, config: { ...saved.config, queryParams: [] } });
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');

    fireEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
    fireEvent.change(screen.getByLabelText('Parameter name 1'), { target: { value: 'debug' } });
    fireEvent.change(screen.getByLabelText('Parameter value 1'), { target: { value: '1' } });
    fireEvent.click(screen.getByLabelText('Enable parameter 1'));
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect(patchBody(calls)).toEqual({
      config: {
        queryParams: [{ key: 'debug', value: '1', enabled: false }],
        headers: saved.config.headers,
        body: { type: 'none' },
      },
    });
  });

  it('removes a header row', async () => {
    const { calls } = editableRequest();
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Headers/);

    fireEvent.click(screen.getByRole('button', { name: 'Remove header 1' }));
    // With none left, one empty row is still shown to type in. It cannot be removed, and it is
    // not saved: the request is sent with no headers.
    expect((screen.getByLabelText('Header name 1') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('button', { name: 'Remove header 1' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect((patchBody(calls)?.['config'] as { headers: unknown[] }).headers).toEqual([]);
  });

  it('blocks saving for an illegal header name and explains why, on the row', async () => {
    editableRequest();
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Headers/);

    fireEvent.change(screen.getByLabelText('Header name 1'), { target: { value: 'Bad Header' } });
    expect(screen.getByText(/Header names can only contain/)).toBeTruthy();
    expect(screen.getByText('Fix 1 problem to save.')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    // The tab itself shows there is a problem, even when another tab is open.
    openTab(/Params/);
    expect(
      within(screen.getByRole('tab', { name: /Headers/ })).getByText('has problems'),
    ).toBeTruthy();

    openTab(/Headers/);
    fireEvent.change(screen.getByLabelText('Header name 1'), {
      target: { value: 'Accept-Language' },
    });
    expect(saveButton().disabled).toBe(false);
  });

  it('puts a server message on the exact row and hides it once the user edits', async () => {
    editableRequest();
    mockApi({
      ...ME,
      'GET /api/v1/workspaces/w1/collections': { body: { data: tree } },
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`PATCH ${WS}/requests/r1`]: apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'config.headers.0.value', message: 'Use a variable such as {{apiToken}}.' },
      ]),
    });
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Headers/);

    fireEvent.change(screen.getByLabelText('Header name 1'), { target: { value: 'X-API-Key' } });
    fireEvent.change(screen.getByLabelText('Header value 1'), { target: { value: 'real-key' } });
    fireEvent.click(saveButton());

    expect(await screen.findByText(/Use a variable such as/)).toBeTruthy();
    expect(screen.getByLabelText('Header value 1').getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(screen.getByLabelText('Header value 1'), { target: { value: '{{apiKey}}' } });
    expect(screen.queryByText(/Use a variable such as/)).toBeNull();
  });
});

describe('request editor: body', () => {
  it('lets JSON be unfinished, warns, and formats it once valid', async () => {
    const { calls } = editableRequest();
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Body/);

    fireEvent.click(screen.getByLabelText('JSON'));
    const body = screen.getByLabelText('Body content') as HTMLTextAreaElement;
    const format = screen.getByRole('button', { name: 'Format JSON' }) as HTMLButtonElement;
    expect(format.disabled).toBe(true);

    fireEvent.change(body, { target: { value: '{"a": ' } });
    expect(screen.getByText(/Not valid JSON yet/)).toBeTruthy();
    expect(saveButton().disabled).toBe(false); // a warning, not an error

    fireEvent.change(body, { target: { value: '{"a":1,"b":[2,3]}' } });
    expect(screen.getByText('Valid JSON')).toBeTruthy();
    fireEvent.click(format);
    expect(body.value).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');

    fireEvent.click(saveButton());
    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect(
      (patchBody(calls)?.['config'] as { body: { type: string; content: string } }).body.type,
    ).toBe('json');
  });

  it('keeps typed content when switching between JSON and text, but not for other types', async () => {
    editableRequest();
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Body/);

    fireEvent.click(screen.getByLabelText('JSON'));
    fireEvent.change(screen.getByLabelText('Body content'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByLabelText('Text'));
    expect((screen.getByLabelText('Body content') as HTMLTextAreaElement).value).toBe('hello');

    fireEvent.click(screen.getByLabelText('Form (URL-encoded)'));
    expect(screen.getByRole('button', { name: 'Add field' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('None'));
    expect(screen.getByText('This request has no body.')).toBeTruthy();
  });

  it('edits form fields with the same row editor', async () => {
    const { calls } = editableRequest();
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Body/);

    fireEvent.click(screen.getByLabelText('Form (URL-encoded)'));
    fireEvent.click(screen.getByRole('button', { name: 'Add field' }));
    fireEvent.change(screen.getByLabelText('Field name 1'), { target: { value: 'grant_type' } });
    fireEvent.change(screen.getByLabelText('Field value 1'), { target: { value: 'client' } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect((patchBody(calls)?.['config'] as { body: unknown }).body).toEqual({
      type: 'form',
      fields: [{ key: 'grant_type', value: 'client', enabled: true }],
    });
  });
});

describe('request editor: settings', () => {
  it('validates the timeout and removes it when cleared', async () => {
    const { calls } = editableRequest({
      ...saved,
      config: { ...saved.config, timeoutMs: 5000 },
    });
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    openTab(/Settings/);

    const timeout = screen.getByLabelText('Timeout (milliseconds)') as HTMLInputElement;
    expect(timeout.value).toBe('5000');

    fireEvent.change(timeout, { target: { value: '5' } });
    expect(screen.getByText(/whole number of milliseconds from 100 to 60000/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);

    fireEvent.change(timeout, { target: { value: '' } });
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect(patchBody(calls)?.['config']).toEqual({
      queryParams: saved.config.queryParams,
      headers: saved.config.headers,
      body: { type: 'none' },
    });
  });
});

// The "prompt when leaving the page" tests are replaced by request-tabs.test.tsx: switching tabs never asks; closing a tab or signing out does.

describe('request editor: other actions', () => {
  it('puts a rejected URL message next to the URL field and keeps what was typed', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`PATCH ${WS}/requests/r1`]: apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'urlTemplate', message: 'Credentials in the URL are not allowed.' },
      ]),
    });
    renderApp('/requests/r1');

    fireEvent.change(await screen.findByLabelText('URL'), {
      target: { value: 'https://u:p@x.test' },
    });
    fireEvent.click(saveButton());

    expect(await screen.findByText(/Credentials in the URL are not allowed/)).toBeTruthy();
    expect((screen.getByLabelText('URL') as HTMLInputElement).value).toBe('https://u:p@x.test');
    expect(screen.getByLabelText('URL').getAttribute('aria-invalid')).toBe('true');
  });

  it('deletes only after confirmation and returns to the dashboard without a prompt', async () => {
    const { calls } = mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`DELETE ${WS}/requests/r1`]: { status: 204 },
    });
    renderApp('/requests/r1');

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(await screen.findByRole('heading', { name: 'Personal workspace' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });

  it('duplicates a request and opens the copy', async () => {
    const copy = { ...saved, id: 'r2', name: 'List users (copy)' };
    mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`POST ${WS}/requests/r1/duplicate`]: { status: 201, body: { data: copy } },
      [`GET ${WS}/requests/r2`]: { body: { data: copy } },
    });
    renderApp('/requests/r1');

    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() => {
      // The original stays open in its own tab; the copy opens in a new one and is the one showing.
      const showing = document.querySelector('[id^="tab-panel-"]:not([hidden])') as HTMLElement;
      expect((within(showing).getByLabelText('Name') as HTMLInputElement).value).toBe(
        'List users (copy)',
      );
    });
    // The second tab's title appears once the copy has loaded: wait for it instead of racing it.
    await waitFor(() => expect(screen.getAllByRole('tab', { name: /List users/ })).toHaveLength(2));
  });

  it('explains when the request no longer exists', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/requests/gone`]: apiError(404, 'NOT_FOUND', 'Request not found.'),
    });
    renderApp('/requests/gone');
    expect(await screen.findByText('This request no longer exists.')).toBeTruthy();
  });

  it('reloading the page shows the same saved configuration (survives refresh)', async () => {
    const { calls } = editableRequest();
    const first = renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Persisted' } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    await waitFor(() => expect(screen.queryByText(/Unsaved changes/)).toBeNull());

    // A refresh drops all in-memory state; the new page load reads from the server again.
    first.unmount();
    renderApp('/requests/r1');
    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('Persisted');
    expect((screen.getByLabelText('Parameter name 1') as HTMLInputElement).value).toBe('page');
  });
});
