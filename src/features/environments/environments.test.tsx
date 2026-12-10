import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import { SECRET_MASK } from '../../lib/secret-mask';
import type { SavedRequest } from '../requests/types';
import type { Environment } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const WS = '/api/v1/workspaces/w1';
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

const env = (over: Partial<Environment> = {}): Environment => ({
  id: 'e1',
  name: 'Local',
  variables: [
    { id: 'v1', key: 'baseUrl', value: 'https://api.local.test', isSecret: false },
    { id: 'v2', key: 'apiToken', value: SECRET_MASK, isSecret: true },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});
const summary = (e: Environment) => ({
  id: e.id,
  name: e.name,
  variableCount: e.variables.length,
  updatedAt: e.updatedAt,
});

/** A fake API where PATCH replaces the stored environment, like the real server. */
function editableEnvironment(start: Environment = env()) {
  let current = start;
  const mocks = mockApi({
    ...ME,
    [`GET ${WS}/environments`]: () => ({ body: { data: [summary(current)] } }),
    [`GET ${WS}/environments/e1`]: () => ({ body: { data: current } }),
    [`PATCH ${WS}/environments/e1`]: ({ body }) => {
      const changes = body as { name?: string; variables?: Environment['variables'] };
      current = {
        ...current,
        ...(changes.name ? { name: changes.name } : {}),
        ...(changes.variables
          ? {
              variables: changes.variables.map((v, i) => ({
                ...v,
                id: v.id ?? `new-${i}`,
                value: v.isSecret ? SECRET_MASK : v.value,
              })),
            }
          : {}),
        updatedAt: '2026-02-02T00:00:00.000Z',
      };
      return { body: { data: current } };
    },
    [`DELETE ${WS}/environments/e1`]: { status: 204 },
  });
  return mocks;
}
const patchBody = (calls: { method: string; body: unknown }[]) =>
  calls.find((c) => c.method === 'PATCH')?.body as {
    name?: string;
    variables?: Record<string, unknown>[];
  };
const saveButton = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

describe('environments list', () => {
  it('is reachable from the header and lists environments with their variable counts', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/environments`]: {
        body: {
          data: [
            summary(env()),
            { ...summary(env({ id: 'e2', name: 'Staging' })), variableCount: 1 },
          ],
        },
      },
    });
    renderApp('/dashboard');
    fireEvent.click(await screen.findByRole('link', { name: 'Environments' }));

    expect(await screen.findByRole('link', { name: 'Local' })).toBeTruthy();
    expect(screen.getByText('2 variables')).toBeTruthy();
    expect(screen.getByText('1 variable')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Staging' }).getAttribute('href')).toBe(
      '/environments/e2',
    );
  });

  it('shows an empty state', async () => {
    mockApi({ ...ME, [`GET ${WS}/environments`]: { body: { data: [] } } });
    renderApp('/environments');
    expect(await screen.findByText(/No environments yet/)).toBeTruthy();
  });

  it('creates an environment and opens it', async () => {
    const created = env({ id: 'e9', name: 'Dev', variables: [] });
    const { calls } = mockApi({
      ...ME,
      [`GET ${WS}/environments`]: { body: { data: [] } },
      [`POST ${WS}/environments`]: { status: 201, body: { data: created } },
      [`GET ${WS}/environments/e9`]: { body: { data: created } },
    });
    renderApp('/environments');
    fireEvent.change(await screen.findByLabelText('New environment name'), {
      target: { value: ' Dev ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create environment' }));

    expect(await screen.findByRole('heading', { name: 'Environment' })).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ name: 'Dev', variables: [] });
  });

  it('shows the server message when the name is taken', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/environments`]: { body: { data: [] } },
      [`POST ${WS}/environments`]: apiError(
        409,
        'CONFLICT',
        'An environment with this name already exists.',
      ),
    });
    renderApp('/environments');
    fireEvent.change(await screen.findByLabelText('New environment name'), {
      target: { value: 'Local' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create environment' }));
    expect(await screen.findByText('An environment with this name already exists.')).toBeTruthy();
  });
});

describe('environment editor', () => {
  it('shows plain values, and a secret only as "Stored securely"', async () => {
    editableEnvironment();
    renderApp('/environments/e1');

    expect(((await screen.findByLabelText('Variable value 1')) as HTMLInputElement).value).toBe(
      'https://api.local.test',
    );
    const secret = screen.getByLabelText('Variable value 2 (stored securely)') as HTMLInputElement;
    expect(secret.type).toBe('password');
    expect(secret.readOnly).toBe(true);
    expect(screen.getByText('Stored securely')).toBeTruthy();
    // A stored secret cannot be turned into a visible value.
    expect((screen.getByLabelText('Variable 2 is secret') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Variable 1 is secret') as HTMLInputElement).disabled).toBe(
      false,
    );
  });

  it('keeps a stored secret when something else changes: the mask and id go back unchanged', async () => {
    const { calls } = editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.change(await screen.findByLabelText('Variable value 1'), {
      target: { value: 'https://api.changed.test' },
    });
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect(patchBody(calls).variables).toEqual([
      { id: 'v1', key: 'baseUrl', value: 'https://api.changed.test', isSecret: false },
      { id: 'v2', key: 'apiToken', value: SECRET_MASK, isSecret: true },
    ]);
    expect(patchBody(calls)).not.toHaveProperty('name');
  });

  it('replaces a secret with a new value (hidden while typing)', async () => {
    const { calls } = editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.click(await screen.findByRole('button', { name: 'Replace variable value 2' }));

    const field = screen.getByLabelText('Variable value 2') as HTMLInputElement;
    expect(field.type).toBe('password');
    expect(field.value).toBe('');
    fireEvent.change(field, { target: { value: 'NEW-SECRET' } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect(patchBody(calls).variables?.[1]).toEqual({
      id: 'v2',
      key: 'apiToken',
      value: 'NEW-SECRET',
      isSecret: true,
    });
    // After saving it is stored securely again, and the typed text is gone from the page.
    expect(await screen.findByLabelText('Variable value 2 (stored securely)')).toBeTruthy();
    expect(document.body.innerHTML).not.toContain('NEW-SECRET');
  });

  it('adds a new secret variable in a hidden field, and removes a variable', async () => {
    const { calls } = editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.click(await screen.findByRole('button', { name: 'Add variable' }));
    fireEvent.change(screen.getByLabelText('Variable name 3'), { target: { value: 'password' } });
    fireEvent.click(screen.getByLabelText('Variable 3 is secret'));
    const value = screen.getByLabelText('Variable value 3') as HTMLInputElement;
    expect(value.type).toBe('password');
    fireEvent.change(value, { target: { value: 'hunter2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove variable 1' }));
    fireEvent.click(saveButton());

    await waitFor(() => expect(patchBody(calls)).toBeDefined());
    expect(patchBody(calls).variables).toEqual([
      { id: 'v2', key: 'apiToken', value: SECRET_MASK, isSecret: true },
      { key: 'password', value: 'hunter2', isSecret: true },
    ]);
  });

  it('renames the environment', async () => {
    const { calls } = editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Local dev' } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(patchBody(calls)?.name).toBe('Local dev'));
  });

  it('blocks saving for a bad or repeated name and says why, on the row', async () => {
    editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.change(await screen.findByLabelText('Variable name 1'), {
      target: { value: 'bad name' },
    });
    expect(await screen.findByText(/Use letters, digits/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Variable name 1'), { target: { value: 'apiToken' } });
    expect(await screen.findByText(/already used in this environment/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Variable name 1'), { target: { value: 'baseUrl' } });
    expect(screen.queryByText(/Error:/)).toBeNull();
  });

  it('puts a server message on the exact row and hides it once the user edits', async () => {
    editableEnvironment();
    mockApi({
      ...ME,
      [`GET ${WS}/environments`]: { body: { data: [summary(env())] } },
      [`GET ${WS}/environments/e1`]: { body: { data: env() } },
      [`PATCH ${WS}/environments/e1`]: apiError(
        422,
        'VALIDATION_ERROR',
        'Some variables are not valid.',
        [
          {
            field: 'variables.0.key',
            message: 'This variable is no longer available. Reload and try again.',
          },
        ],
      ),
    });
    renderApp('/environments/e1');
    fireEvent.change(await screen.findByLabelText('Variable value 1'), { target: { value: 'x' } });
    fireEvent.click(saveButton());
    expect(await screen.findByText(/no longer available/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Variable value 1'), { target: { value: 'y' } });
    expect(screen.queryByText(/no longer available/)).toBeNull();
  });

  it('asks before leaving with unsaved edits', async () => {
    editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.change(await screen.findByLabelText('Variable value 1'), { target: { value: 'x' } });
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: '← All environments' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Unsaved changes' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect((screen.getByLabelText('Variable value 1') as HTMLInputElement).value).toBe('x');
  });

  it('deletes only after confirmation', async () => {
    const { calls } = editableEnvironment();
    renderApp('/environments/e1');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const group = screen.getByRole('group', { name: 'Confirm deleting this environment' });
    fireEvent.click(within(group).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    expect(await screen.findByRole('heading', { name: 'Environments' })).toBeTruthy();
  });

  it('explains when the environment no longer exists', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/environments`]: { body: { data: [] } },
      [`GET ${WS}/environments/e1`]: apiError(404, 'NOT_FOUND', 'Environment not found.'),
    });
    renderApp('/environments/e1');
    expect(await screen.findByText('This environment no longer exists.')).toBeTruthy();
  });
});

describe('using an environment in the request editor', () => {
  const request: SavedRequest = {
    id: 'r1',
    collectionId: 'c1',
    folderId: null,
    name: 'List users',
    method: 'GET',
    urlTemplate: '{{baseUrl}}/users',
    description: null,
    config: { queryParams: [], headers: [], body: { type: 'none' } },
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const execution = {
    outcome: 'response',
    durationMs: 5,
    redirects: [],
    response: {
      statusCode: 200,
      statusText: 'OK',
      headers: [],
      contentType: 'text/plain',
      bodyText: 'ok',
      bodyIsBinary: false,
      bodyTruncated: false,
      sizeBytes: 2,
      finalUrl: 'https://api.local.test/users',
    },
  };

  function open(
    environments: Environment[] = [env(), env({ id: 'e2', name: 'Staging', variables: [] })],
    saved = request,
  ) {
    return mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`GET ${WS}/environments`]: { body: { data: environments.map(summary) } },
      ...Object.fromEntries(
        environments.map((e) => [`GET ${WS}/environments/${e.id}`, { body: { data: e } }]),
      ),
      [`POST ${WS}/executions`]: { body: { data: execution } },
    });
  }
  const select = async () => (await screen.findByLabelText('Environment')) as HTMLSelectElement;

  it('asks the user to choose an environment when the request uses variables', async () => {
    open();
    renderApp('/requests/r1');
    expect(
      await screen.findByText(/Uses variables \(baseUrl\)\. Choose an environment/),
    ).toBeTruthy();
    expect(screen.queryByText(/Resolves to/)).toBeNull();
  });

  it('shows the resolved URL, and it changes when the environment changes', async () => {
    open([
      env(),
      env({
        id: 'e2',
        name: 'Staging',
        variables: [
          { id: 'x', key: 'baseUrl', value: 'https://api.staging.test', isSecret: false },
        ],
      }),
    ]);
    renderApp('/requests/r1');
    const choose = await select();
    await waitFor(() => expect(within(choose).getAllByRole('option')).toHaveLength(3));

    fireEvent.change(choose, { target: { value: 'e1' } });
    expect(await screen.findByText('Resolves to: https://api.local.test/users')).toBeTruthy();
    expect(screen.queryByText(/Uses variables/)).toBeNull();

    fireEvent.change(choose, { target: { value: 'e2' } });
    expect(await screen.findByText('Resolves to: https://api.staging.test/users')).toBeTruthy();
  });

  it('warns about variables the chosen environment does not define', async () => {
    open([env(), env({ id: 'e2', name: 'Staging', variables: [] })]);
    renderApp('/requests/r1');
    const choose = await select();
    await waitFor(() => expect(within(choose).getAllByRole('option')).toHaveLength(3));
    fireEvent.change(choose, { target: { value: 'e2' } });
    expect(await screen.findByText(/Not defined in "Staging": baseUrl/)).toBeTruthy();
  });

  it('warns about variables used in headers and bodies too, not only the URL', async () => {
    open([env()], {
      ...request,
      urlTemplate: 'https://a.test/',
      config: {
        queryParams: [],
        headers: [{ key: 'Authorization', value: 'Bearer {{missingToken}}', enabled: true }],
        body: { type: 'none' },
      },
    });
    renderApp('/requests/r1');
    const choose = await select();
    await waitFor(() => expect(within(choose).getAllByRole('option')).toHaveLength(2));
    fireEvent.change(choose, { target: { value: 'e1' } });
    expect(await screen.findByText(/Not defined in "Local": missingToken/)).toBeTruthy();
  });

  it('never shows a secret value in the resolved URL', async () => {
    open(
      [
        env({
          variables: [
            { id: 'a', key: 'host', value: 'https://api.local.test', isSecret: false },
            { id: 'b', key: 'token', value: SECRET_MASK, isSecret: true },
          ],
        }),
      ],
      { ...request, urlTemplate: '{{host}}/bot{{token}}/send' },
    );
    renderApp('/requests/r1');
    const choose = await select();
    await waitFor(() => expect(within(choose).getAllByRole('option')).toHaveLength(2));
    fireEvent.change(choose, { target: { value: 'e1' } });
    expect(
      await screen.findByText(`Resolves to: https://api.local.test/bot${SECRET_MASK}/send`),
    ).toBeTruthy();
  });

  it('sends the chosen environment with the request', async () => {
    const { calls } = open();
    renderApp('/requests/r1');
    const choose = await select();
    await waitFor(() => expect(within(choose).getAllByRole('option')).toHaveLength(3));
    fireEvent.change(choose, { target: { value: 'e1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');

    const sent = calls.find((c) => c.path === `${WS}/executions`)?.body as Record<string, unknown>;
    expect(sent['environmentId']).toBe('e1');
    expect(sent['requestId']).toBe('r1');
  });

  it('sends no environment when none is chosen', async () => {
    const { calls } = open();
    renderApp('/requests/r1');
    await select();
    fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    expect(calls.find((c) => c.path === `${WS}/executions`)?.body).not.toHaveProperty(
      'environmentId',
    );
  });

  it('remembers the choice in this browser, and forgets one that no longer exists', async () => {
    open();
    renderApp('/requests/r1');
    const choose = await select();
    await waitFor(() => expect(within(choose).getAllByRole('option')).toHaveLength(3));
    fireEvent.change(choose, { target: { value: 'e2' } });
    cleanup();

    open();
    renderApp('/requests/r1');
    await waitFor(async () => expect(((await select()) as HTMLSelectElement).value).toBe('e2'));
    cleanup();

    // Staging is deleted: the remembered choice becomes "Set environment" (none) instead of failing.
    open([env()]);
    renderApp('/requests/r1');
    const again = await select();
    await waitFor(() => expect(within(again).getAllByRole('option')).toHaveLength(2));
    expect(again.value).toBe('');
  });
});
