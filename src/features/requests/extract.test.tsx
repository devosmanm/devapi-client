import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, SESSION } from '../../test/render-app';
import type { ExtractRow, SavedRequest } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const WS = '/api/v1/workspaces/w1';

const saved = (extract?: ExtractRow[]): SavedRequest =>
  ({
    id: 'r1',
    collectionId: 'c1',
    folderId: null,
    name: 'Login',
    method: 'POST',
    urlTemplate: 'https://api.example.test/login',
    description: null,
    config: {
      queryParams: [],
      headers: [],
      body: { type: 'none' },
      ...(extract ? { extract } : {}),
    },
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as SavedRequest;

const answered = (extractions?: unknown) => ({
  outcome: 'response',
  durationMs: 5,
  redirects: [],
  response: {
    statusCode: 200,
    statusText: 'OK',
    headers: [],
    contentType: 'application/json',
    bodyText: '{"token":"T"}',
    bodyIsBinary: false,
    bodyTruncated: false,
    sizeBytes: 13,
    finalUrl: 'https://api.example.test/login',
  },
  ...(extractions ? { extractions } : {}),
});

function open(request = saved(), execution: unknown = answered()) {
  let current = request;
  const mocks = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/requests/r1`]: () => ({ body: { data: current } }),
    [`PATCH ${WS}/requests/r1`]: ({ body }: { body: unknown }) => {
      current = { ...current, ...(body as object) } as SavedRequest;
      return { body: { data: current } };
    },
    [`POST ${WS}/executions`]: () => ({ body: { data: execution } }),
  });
  renderApp('/requests/r1');
  return mocks;
}

const openTab = async () => {
  await screen.findByLabelText('Name');
  fireEvent.click(screen.getByRole('tab', { name: /^Save values/ }));
};
const rowLabel = (name: string) => screen.getByLabelText(name);
const type = (label: string, value: string) =>
  fireEvent.change(rowLabel(label), { target: { value } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));
const saveButton = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
const patchedConfig = (calls: { method: string; body: unknown }[]) =>
  (calls.find((c) => c.method === 'PATCH')?.body as { config: Record<string, unknown> }).config;

describe('Save values tab', () => {
  it('explains itself, and starts with no rows and nothing to save', async () => {
    open();
    await openTab();
    expect(
      screen.getByText(/copy a value from the response into an environment variable/),
    ).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Values to save' })).toBeNull();
    expect(saveButton().disabled).toBe(true);
  });

  it('adds a row for a secret JSON field, and saves it with the request', async () => {
    const { calls } = open();
    await openTab();
    fireEvent.click(screen.getByRole('button', { name: 'Add a value to save' }));
    // A secret by default: the common case is a login token.
    expect((screen.getByLabelText('Secret') as HTMLInputElement).checked).toBe(true);
    type('JSON path, row 1', '$.data.token');
    type('Variable name, row 1', 'token');
    expect(screen.getByRole('tab', { name: /^Save values\s*\(1\)/ })).toBeTruthy();
    save();

    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(patchedConfig(calls)['extract']).toEqual([
      { from: 'jsonPath', path: '$.data.token', variable: 'token', secret: true },
    ]);
  });

  it('can read a header instead, and switch a row back', async () => {
    const { calls } = open();
    await openTab();
    fireEvent.click(screen.getByRole('button', { name: 'Add a value to save' }));
    fireEvent.change(screen.getByLabelText('Where to read it, row 1'), {
      target: { value: 'header' },
    });
    type('Header name, row 1', 'X-Session-Id');
    type('Variable name, row 1', 'session');
    fireEvent.click(screen.getByLabelText('Secret'));
    save();

    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(patchedConfig(calls)['extract']).toEqual([
      { from: 'header', name: 'X-Session-Id', variable: 'session', secret: false },
    ]);
  });

  it('shows problems next to the field and blocks saving until they are fixed', async () => {
    open();
    await openTab();
    fireEvent.click(screen.getByRole('button', { name: 'Add a value to save' }));
    expect(screen.getByText('Enter a variable name.')).toBeTruthy();
    expect(screen.getByText(/Enter a path starting with \$/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);

    type('JSON path, row 1', '$.items[*].id');
    expect(screen.getByText(/Wildcards, filters and "\.\." are not supported/)).toBeTruthy();
    type('JSON path, row 1', '$.items[0].id');
    type('Variable name, row 1', '1 bad');
    expect(screen.getByText(/Use letters, digits/)).toBeTruthy();
    type('Variable name, row 1', 'firstId');
    expect(saveButton().disabled).toBe(false);
  });

  it('refuses two rows that save to the same variable', async () => {
    open(
      saved([
        { from: 'jsonPath', path: '$.a', variable: 'x', secret: false },
        { from: 'jsonPath', path: '$.b', variable: 'x', secret: false },
      ]),
    );
    await openTab();
    expect(screen.getByText('Two rows save to the same variable.')).toBeTruthy();
  });

  it('removes a row, and removing the last one forgets the setting entirely', async () => {
    const { calls } = open(saved([{ from: 'jsonPath', path: '$.t', variable: 't', secret: true }]));
    await openTab();
    fireEvent.click(screen.getByRole('button', { name: 'Remove, row 1' }));
    expect(screen.queryByRole('list', { name: 'Values to save' })).toBeNull();
    save();
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    // No empty list is sent: a request with no rows has no "extract" at all.
    expect('extract' in patchedConfig(calls)).toBe(false);
  });

  it('asks for an environment when rows exist but none is selected', async () => {
    open(saved([{ from: 'jsonPath', path: '$.t', variable: 't', secret: true }]));
    await openTab();
    expect(screen.getByText(/Choose an environment above/)).toBeTruthy();
  });
});

describe('what a send saved', () => {
  const send = async () => {
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    return screen.findByRole('region', { name: 'Response' });
  };

  it('names the variables that were saved, marks a secret, and never shows a value', async () => {
    open(
      saved(),
      answered([
        { variable: 'token', secret: true, status: 'saved' },
        { variable: 'userId', secret: false, status: 'saved' },
      ]),
    );
    const response = within(await send());
    const notice = await response.findByRole('status', { name: 'Values saved from this response' });
    expect(notice.textContent).toContain(
      'Saved to the environment: {{token}} (secret), {{userId}}.',
    );
  });

  it('explains each row that could not be saved', async () => {
    open(
      saved(),
      answered([
        { variable: 'a', secret: false, status: 'not_found' },
        { variable: 'b', secret: false, status: 'not_simple' },
        { variable: 'c', secret: false, status: 'no_environment' },
        { variable: 'd', secret: false, status: 'limit' },
        { variable: 'e', secret: false, status: 'too_long' },
        { variable: 'f', secret: false, status: 'failed' },
      ]),
    );
    const notice = within(await send()).getByRole('status', {
      name: 'Values saved from this response',
    });
    expect(notice.textContent).toContain('{{a}} was not found in this response.');
    expect(notice.textContent).toContain('{{b}} points at an object, a list or null');
    expect(notice.textContent).toContain('{{c}} was not saved: choose an environment first.');
    expect(notice.textContent).toContain('{{d}} was not saved: the environment already has');
    expect(notice.textContent).toContain('{{e}} is too long to save');
    expect(notice.textContent).toContain('{{f}} could not be saved.');
    expect(notice.textContent).not.toContain('Saved to the environment');
  });

  it('shows nothing extra for a request with no rows', async () => {
    open();
    const response = within(await send());
    await response.findByText('200 OK');
    expect(response.queryByRole('status', { name: 'Values saved from this response' })).toBeNull();
  });

  it('reads the environments again, because a send can change them', async () => {
    const { calls } = open(saved(), answered([{ variable: 't', secret: true, status: 'saved' }]));
    await send();
    await waitFor(() =>
      expect(
        calls.filter((c) => c.method === 'GET' && c.path === `${WS}/environments`).length,
      ).toBeGreaterThanOrEqual(2),
    );
  });
});
