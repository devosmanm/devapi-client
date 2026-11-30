import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import type { SavedRequest } from '../requests/types';
import type { AssertionDto, TestRun } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const WS = '/api/v1/workspaces/w1';
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

const saved: SavedRequest = {
  id: 'r1',
  collectionId: 'c1',
  folderId: null,
  name: 'Get user',
  method: 'GET',
  urlTemplate: 'https://api.example.com/users/7',
  description: null,
  config: { queryParams: [], headers: [], body: { type: 'none' } },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const stored: AssertionDto[] = [
  { id: 'a1', type: 'status', operator: 'equals', expected: 200, enabled: true },
  {
    id: 'a2',
    type: 'jsonPath',
    path: '$.user.name',
    operator: 'equals',
    expected: 'Ada',
    enabled: true,
  },
  { id: 'a3', type: 'header', name: 'Content-Type', operator: 'exists', enabled: false },
];

const run = (over: Partial<TestRun> = {}): TestRun => ({
  execution: {
    outcome: 'response',
    durationMs: 120,
    redirects: [],
    response: {
      statusCode: 200,
      statusText: 'OK',
      headers: [],
      contentType: 'application/json',
      bodyText: '{}',
      bodyIsBinary: false,
      bodyTruncated: false,
      sizeBytes: 2,
      finalUrl: 'https://api.example.com/users/7',
    },
  },
  results: [
    { assertionId: 'a1', status: 'passed', message: 'Status is 200.' },
    {
      assertionId: 'a2',
      status: 'failed',
      message: '$.user.name is "Grace" (string), expected "Ada" (string).',
    },
    { assertionId: 'a3', status: 'skipped', message: 'Switched off.' },
  ],
  summary: { total: 3, passed: 1, failed: 1, errors: 0, skipped: 1 },
  ...over,
});

/** A fake server where PUT stores what it receives, like the real one (with new ids). */
function open(initial: AssertionDto[] = stored, testReply: unknown = { body: { data: run() } }) {
  let current = initial;
  const mocks = mockApi({
    ...ME,
    [`GET ${WS}/requests/r1`]: { body: { data: saved } },
    [`GET ${WS}/requests/r1/assertions`]: () => ({ body: { data: current } }),
    [`PUT ${WS}/requests/r1/assertions`]: ({ body }) => {
      const sent = (body as { assertions: Omit<AssertionDto, 'id'>[] }).assertions;
      current = sent.map((a, i) => ({ ...a, id: `n${i + 1}` }) as AssertionDto);
      return { body: { data: current } };
    },
    [`POST ${WS}/requests/r1/test`]: testReply as never,
  });
  renderApp('/requests/r1');
  return mocks;
}

async function openTests() {
  await screen.findByLabelText('Name');
  fireEvent.click(screen.getByRole('tab', { name: /Tests/ }));
}
const saveButton = () =>
  screen.getByRole('button', { name: 'Save assertions' }) as HTMLButtonElement;
const runButton = () => screen.getByRole('button', { name: 'Run tests' }) as HTMLButtonElement;
const putBody = (calls: { method: string; path: string; body: unknown }[]) =>
  calls.find((c) => c.method === 'PUT')?.body as { assertions: Record<string, unknown>[] };

describe('the Tests tab', () => {
  it('is on a saved request, and not on a draft', async () => {
    open();
    await screen.findByLabelText('Name');
    expect(screen.getByRole('tab', { name: /Tests/ })).toBeTruthy();
    cleanup();

    mockApi({ ...ME });
    renderApp('/requests/new?collectionId=c1');
    await screen.findByLabelText('Name');
    expect(screen.queryByRole('tab', { name: /Tests/ })).toBeNull();
  });

  it('shows the saved assertions, filled in', async () => {
    open();
    await openTests();
    expect(((await screen.findByLabelText('Assertion 1 type')) as HTMLSelectElement).value).toBe(
      'status',
    );
    expect((screen.getByLabelText('Assertion 1 value') as HTMLInputElement).value).toBe('200');
    expect((screen.getByLabelText('Assertion 2 path') as HTMLInputElement).value).toBe(
      '$.user.name',
    );
    expect((screen.getByLabelText('Assertion 2 value') as HTMLInputElement).value).toBe('Ada');
    expect((screen.getByLabelText('Assertion 3 header name') as HTMLInputElement).value).toBe(
      'Content-Type',
    );
    expect((screen.getByLabelText('Assertion 3 is on') as HTMLInputElement).checked).toBe(false);
    // "exists" takes no value.
    expect(screen.queryByLabelText('Assertion 3 value')).toBeNull();
  });

  it('says so when there are none, and when loading fails', async () => {
    open([]);
    await openTests();
    expect(await screen.findByText('No assertions yet.')).toBeTruthy();
    cleanup();

    mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`GET ${WS}/requests/r1/assertions`]: apiError(500, 'INTERNAL_ERROR', 'x'),
    });
    renderApp('/requests/r1');
    await openTests();
    expect(await screen.findByText('Could not load the tests of this request.')).toBeTruthy();
  });
});

describe('editing and saving assertions', () => {
  it('adds an assertion and sends the whole list', async () => {
    const { calls } = open([]);
    await openTests();
    fireEvent.click(await screen.findByRole('button', { name: 'Add assertion' }));
    expect(saveButton().disabled).toBe(false);
    expect(screen.getByText(/Unsaved assertions/)).toBeTruthy();
    fireEvent.click(saveButton());

    await waitFor(() => expect(putBody(calls)).toBeDefined());
    expect(putBody(calls).assertions).toEqual([
      { type: 'status', operator: 'equals', expected: 200, enabled: true },
    ]);
    await waitFor(() => expect(screen.queryByText(/Unsaved assertions/)).toBeNull());
    expect(saveButton().disabled).toBe(true);
  });

  it('builds each kind of assertion from the fields', async () => {
    const { calls } = open([]);
    await openTests();
    const add = await screen.findByRole('button', { name: 'Add assertion' });
    for (let i = 0; i < 6; i++) fireEvent.click(add);

    // 2: response time
    fireEvent.change(screen.getByLabelText('Assertion 2 type'), { target: { value: 'duration' } });
    fireEvent.change(screen.getByLabelText('Assertion 2 value'), { target: { value: '750' } });
    // 3: body text
    fireEvent.change(screen.getByLabelText('Assertion 3 type'), {
      target: { value: 'bodyContains' },
    });
    fireEvent.change(screen.getByLabelText('Assertion 3 operator'), {
      target: { value: 'notContains' },
    });
    fireEvent.change(screen.getByLabelText('Assertion 3 value'), { target: { value: 'error' } });
    // 4: JSON path with a number
    fireEvent.change(screen.getByLabelText('Assertion 4 type'), { target: { value: 'jsonPath' } });
    fireEvent.change(screen.getByLabelText('Assertion 4 path'), { target: { value: '$.user.id' } });
    fireEvent.change(screen.getByLabelText('Assertion 4 value type'), {
      target: { value: 'number' },
    });
    fireEvent.change(screen.getByLabelText('Assertion 4 value'), { target: { value: '7' } });
    // 5: JSON path that must be true
    fireEvent.change(screen.getByLabelText('Assertion 5 type'), { target: { value: 'jsonPath' } });
    fireEvent.change(screen.getByLabelText('Assertion 5 path'), {
      target: { value: '$.user.active' },
    });
    fireEvent.change(screen.getByLabelText('Assertion 5 value type'), {
      target: { value: 'boolean' },
    });
    // 1 (left as status) and a header that must exist, in row 6
    fireEvent.change(screen.getByLabelText('Assertion 6 type'), { target: { value: 'header' } });
    fireEvent.change(screen.getByLabelText('Assertion 6 header name'), {
      target: { value: ' X-Trace ' },
    });
    fireEvent.change(screen.getByLabelText('Assertion 6 operator'), {
      target: { value: 'exists' },
    });
    expect(screen.queryByLabelText('Assertion 6 value')).toBeNull();

    fireEvent.click(saveButton());
    await waitFor(() => expect(putBody(calls)).toBeDefined());
    expect(putBody(calls).assertions).toEqual([
      { type: 'status', operator: 'equals', expected: 200, enabled: true },
      { type: 'duration', operator: 'lessThan', expected: 750, enabled: true },
      { type: 'bodyContains', operator: 'notContains', expected: 'error', enabled: true },
      { type: 'jsonPath', path: '$.user.id', operator: 'equals', expected: 7, enabled: true },
      {
        type: 'jsonPath',
        path: '$.user.active',
        operator: 'equals',
        expected: true,
        enabled: true,
      },
      { type: 'header', name: 'X-Trace', operator: 'exists', enabled: true },
    ]);
  });

  it('can compare a JSON path with null', async () => {
    const { calls } = open([]);
    await openTests();
    fireEvent.click(await screen.findByRole('button', { name: 'Add assertion' }));
    fireEvent.change(screen.getByLabelText('Assertion 1 type'), { target: { value: 'jsonPath' } });
    fireEvent.change(screen.getByLabelText('Assertion 1 path'), { target: { value: '$.deleted' } });
    fireEvent.change(screen.getByLabelText('Assertion 1 value type'), {
      target: { value: 'null' },
    });
    expect(screen.queryByLabelText('Assertion 1 value')).toBeNull();
    fireEvent.click(saveButton());
    await waitFor(() => expect(putBody(calls)).toBeDefined());
    expect(putBody(calls).assertions[0]).toEqual({
      type: 'jsonPath',
      path: '$.deleted',
      operator: 'equals',
      expected: null,
      enabled: true,
    });
  });

  it('removes an assertion, switches one off, and a change of type starts fresh', async () => {
    const { calls } = open();
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    fireEvent.click(screen.getByRole('button', { name: 'Remove assertion 3' }));
    fireEvent.click(screen.getByLabelText('Assertion 2 is on'));
    fireEvent.change(screen.getByLabelText('Assertion 1 type'), { target: { value: 'header' } });
    expect((screen.getByLabelText('Assertion 1 value') as HTMLInputElement).value).toBe('');
    fireEvent.change(screen.getByLabelText('Assertion 1 header name'), {
      target: { value: 'X-A' },
    });
    fireEvent.change(screen.getByLabelText('Assertion 1 value'), { target: { value: 'b' } });
    fireEvent.click(saveButton());

    await waitFor(() => expect(putBody(calls)).toBeDefined());
    expect(putBody(calls).assertions).toEqual([
      { type: 'header', name: 'X-A', operator: 'equals', expected: 'b', enabled: true },
      {
        type: 'jsonPath',
        path: '$.user.name',
        operator: 'equals',
        expected: 'Ada',
        enabled: false,
      },
    ]);
  });

  it('blocks saving and says why on the row', async () => {
    open([]);
    await openTests();
    fireEvent.click(await screen.findByRole('button', { name: 'Add assertion' }));
    fireEvent.change(screen.getByLabelText('Assertion 1 value'), { target: { value: '700' } });
    expect(await screen.findByText(/Enter a status code from 100 to 599/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText('Fix 1 problem to save.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Assertion 1 type'), { target: { value: 'jsonPath' } });
    fireEvent.change(screen.getByLabelText('Assertion 1 path'), { target: { value: 'user.name' } });
    expect(await screen.findByText(/A path starts with \$/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
  });

  it('puts a server message on the exact row and clears it when the user edits', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`GET ${WS}/requests/r1/assertions`]: { body: { data: [] } },
      [`PUT ${WS}/requests/r1/assertions`]: apiError(
        400,
        'VALIDATION_ERROR',
        'The request is invalid.',
        [{ field: 'assertions.0.path', message: 'Wildcards are not supported by the server.' }],
      ),
    });
    renderApp('/requests/r1');
    await openTests();
    fireEvent.click(await screen.findByRole('button', { name: 'Add assertion' }));
    fireEvent.change(screen.getByLabelText('Assertion 1 type'), { target: { value: 'jsonPath' } });
    fireEvent.change(screen.getByLabelText('Assertion 1 path'), { target: { value: '$.a' } });
    fireEvent.click(saveButton());
    expect(await screen.findByText(/Wildcards are not supported by the server/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Assertion 1 path'), { target: { value: '$.b' } });
    expect(screen.queryByText(/Wildcards are not supported by the server/)).toBeNull();
  });

  it('does not save the whole request when Enter is pressed in a field', async () => {
    const { calls } = open();
    await openTests();
    const field = await screen.findByLabelText('Assertion 1 value');
    const notPrevented = fireEvent.keyDown(field, { key: 'Enter' });
    expect(notPrevented).toBe(false); // the panel cancelled it, so the form cannot submit
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('running the tests', () => {
  it('runs the saved assertions and shows one result each, with the summary', async () => {
    const { calls } = open();
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    fireEvent.click(runButton());

    const results = await screen.findByLabelText('Test results');
    expect(within(results).getByText(/1 passed, 1 failed/)).toBeTruthy();
    expect(within(results).getByText(/1 skipped/)).toBeTruthy();
    expect(within(results).getByText('200 OK')).toBeTruthy();
    expect(within(results).getByText('Passed')).toBeTruthy();
    expect(within(results).getByText('Failed')).toBeTruthy();
    expect(within(results).getByText('Skipped')).toBeTruthy();
    expect(within(results).getByText('Status code equals 200')).toBeTruthy();
    expect(within(results).getByText('$.user.name equals "Ada"')).toBeTruthy();
    expect(within(results).getByText(/is "Grace" \(string\), expected "Ada"/)).toBeTruthy();
    expect(
      calls.find((c) => c.method === 'POST' && c.path === `${WS}/requests/r1/test`)?.body,
    ).toEqual({});
  });

  it('cannot run with unsaved assertions, and says why', async () => {
    open();
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    expect(runButton().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Assertion 1 value'), { target: { value: '201' } });
    expect(runButton().disabled).toBe(true);
    expect(screen.getByText('Save the assertions to run them.')).toBeTruthy();
  });

  it('cannot run without a switched-on saved assertion', async () => {
    open([{ id: 'a1', type: 'status', operator: 'equals', expected: 200, enabled: false }]);
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    expect(runButton().disabled).toBe(true);
    expect(screen.getByText('Add and save at least one switched-on assertion.')).toBeTruthy();
  });

  it('says that a test runs the saved request, and warns about unsaved edits', async () => {
    open();
    await screen.findByLabelText('Name');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('tab', { name: /Tests/ }));
    expect(await screen.findByText(/sends the/)).toBeTruthy();
    expect(screen.getByText(/This request has unsaved changes; they are not sent/)).toBeTruthy();
  });

  it('shows a request that could not be sent as failed, with the reason', async () => {
    open(stored, {
      body: {
        data: run({
          execution: {
            outcome: 'transport_error',
            durationMs: 5,
            redirects: [],
            transportError: { code: 'TIMEOUT', message: 'too slow' },
          },
          results: [
            {
              assertionId: 'a1',
              status: 'failed',
              message: 'No response was received (TIMEOUT), so this could not pass.',
            },
            {
              assertionId: 'a2',
              status: 'failed',
              message: 'No response was received (TIMEOUT), so this could not pass.',
            },
            { assertionId: 'a3', status: 'skipped', message: 'Switched off.' },
          ],
          summary: { total: 3, passed: 0, failed: 2, errors: 0, skipped: 1 },
        }),
      },
    });
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    fireEvent.click(runButton());
    const results = await screen.findByLabelText('Test results');
    expect(within(results).getByText(/No response was received \(TIMEOUT\)\.$/)).toBeTruthy();
    expect(within(results).getAllByText('Failed')).toHaveLength(2);
  });

  it('separates "could not check" from "failed"', async () => {
    open(stored, {
      body: {
        data: run({
          results: [
            { assertionId: 'a1', status: 'passed', message: 'ok' },
            { assertionId: 'a2', status: 'error', message: 'The response body is not valid JSON.' },
            { assertionId: 'a3', status: 'skipped', message: 'Switched off.' },
          ],
          summary: { total: 3, passed: 1, failed: 0, errors: 1, skipped: 1 },
        }),
      },
    });
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    fireEvent.click(runButton());
    const results = await screen.findByLabelText('Test results');
    expect(within(results).getByText('Could not check')).toBeTruthy();
    expect(within(results).getByText(/1 could not be checked/)).toBeTruthy();
  });

  it('shows what the server says when the test cannot start', async () => {
    open(
      stored,
      apiError(422, 'VALIDATION_ERROR', 'Add at least one switched-on assertion first.'),
    );
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    fireEvent.click(runButton());
    expect(await screen.findByText('Add at least one switched-on assertion first.')).toBeTruthy();
  });

  it('shows messages from the other server as text, never as markup', async () => {
    const hostile = '<img src=x onerror="window.__pwned=1"><b>bold</b>';
    open(stored, {
      body: {
        data: run({
          results: [
            { assertionId: 'a1', status: 'failed', message: hostile },
            { assertionId: 'a2', status: 'passed', message: 'ok' },
            { assertionId: 'a3', status: 'skipped', message: 'Switched off.' },
          ],
        }),
      },
    });
    const { container } = { container: document.body };
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    fireEvent.click(runButton());
    await screen.findByText(hostile);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('li b')).toBeNull();
    expect((window as unknown as Record<string, unknown>)['__pwned']).toBeUndefined();
  });

  it('sends the chosen environment with the test', async () => {
    window.localStorage.setItem('devapi.activeEnvironment.w1', 'e1');
    const { calls } = mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
      [`GET ${WS}/environments`]: {
        body: {
          data: [
            { id: 'e1', name: 'Local', variableCount: 0, updatedAt: '2026-01-01T00:00:00.000Z' },
          ],
        },
      },
      [`GET ${WS}/environments/e1`]: {
        body: {
          data: {
            id: 'e1',
            name: 'Local',
            variables: [],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      },
      [`GET ${WS}/requests/r1/assertions`]: { body: { data: stored } },
      [`POST ${WS}/requests/r1/test`]: { body: { data: run() } },
    });
    renderApp('/requests/r1');
    await openTests();
    await screen.findByLabelText('Assertion 1 type');
    await waitFor(() =>
      expect((screen.getByLabelText('Environment') as HTMLSelectElement).value).toBe('e1'),
    );
    fireEvent.click(runButton());
    await screen.findByLabelText('Test results');
    expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/test'))?.body).toEqual({
      environmentId: 'e1',
    });
  });
});
