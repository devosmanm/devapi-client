import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION, type MockRoutes } from '../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const WS = '/api/v1/workspaces/w1';
const request = (id: string, name: string, method = 'GET') => ({ id, name, method, sortOrder: 0 });
const TREE = [
  {
    id: 'c1',
    name: 'Shop',
    description: null,
    sortOrder: 0,
    folders: [
      {
        id: 'f1',
        name: 'Auth',
        sortOrder: 0,
        folders: [],
        requests: [request('r1', 'Log in', 'POST')],
      },
    ],
    requests: [request('r2', 'List orders'), request('r3', 'Health')],
  },
];

const answer = (statusCode: number, extra: Record<string, unknown> = {}) => ({
  outcome: 'response',
  durationMs: 20,
  redirects: [],
  response: {
    statusCode,
    statusText: '',
    headers: [],
    contentType: null,
    bodyText: '',
    bodyIsBinary: false,
    bodyTruncated: false,
    sizeBytes: 0,
    finalUrl: 'https://x.test/',
  },
  ...extra,
});

const noTests = (...ids: string[]): MockRoutes =>
  Object.fromEntries(
    ids.map((id) => [`GET ${WS}/requests/${id}/assertions`, { body: { data: [] } }]),
  );

function open(routes: MockRoutes = {}, at = '/collections/c1/run') {
  const sent: unknown[] = [];
  const mocks = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/collections`]: { body: { data: TREE } },
    ...noTests('r1', 'r2', 'r3'),
    [`POST ${WS}/executions`]: ({ body }) => {
      sent.push(body);
      const id = (body as { requestId: string }).requestId;
      return { body: { data: answer(id === 'r2' ? 500 : 200) } };
    },
    ...routes,
  });
  renderApp(at);
  return { ...mocks, sent };
}

const list = () => screen.findByRole('list', { name: 'Requests in this run' });
const rows = async () =>
  within(await list())
    .getAllByRole('listitem')
    .filter((row) => row.getAttribute('aria-label'));
const names = async () => (await rows()).map((row) => row.getAttribute('aria-label'));
const row = async (name: string) => within(within(await list()).getByRole('listitem', { name }));
/** Presses Run once it can be pressed (it waits for the environments to load). */
async function pressRun(count: number) {
  const name = `Run ${count} request${count === 1 ? '' : 's'}`;
  await waitFor(() =>
    expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(screen.getByRole('button', { name }));
}
const result = () => screen.getByRole('status', { name: 'Run result' });
const finished = () => waitFor(() => expect(result().textContent).toMatch(/^Finished/));

describe('the run page', () => {
  it('is reached from the collection page', async () => {
    open({}, '/collections/c1');
    fireEvent.click(await screen.findByRole('link', { name: 'Run' }));
    expect(await screen.findByRole('heading', { name: 'Run: Shop' })).toBeTruthy();
  });

  it('lists the requests in sidebar order and sends nothing until asked', async () => {
    const { calls } = open();
    expect(await names()).toEqual(['Log in', 'List orders', 'Health']);
    expect((await row('Log in')).getByText('Auth')).toBeTruthy();
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });

  it('sends each saved request by its id and shows what passed and failed', async () => {
    const { sent } = open();
    await list();
    await pressRun(3);
    await finished();

    // Only the id goes to the server: it reads the stored request and its credentials itself.
    expect(sent).toEqual([{ requestId: 'r1' }, { requestId: 'r2' }, { requestId: 'r3' }]);
    expect(result().textContent).toBe('Finished. 2 passed, 1 failed, 0 not run.');
    expect((await row('Log in')).getByText('Passed')).toBeTruthy();
    const failed = await row('List orders');
    expect(failed.getByText('Failed')).toBeTruthy();
    expect(failed.getByText(/status was 500/)).toBeTruthy();
  });

  it('can leave requests out and change the order for this run', async () => {
    const { sent } = open();
    await list();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include List orders' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Health up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Health up' }));
    expect(await names()).toEqual(['Health', 'Log in', 'List orders']);
    await pressRun(2);
    await finished();
    expect(sent).toEqual([{ requestId: 'r3' }, { requestId: 'r1' }]);
  });

  it('can run just one folder', async () => {
    const { sent } = open({}, '/folders/f1/run');
    expect(await names()).toEqual(['Log in']);
    await pressRun(1);
    await finished();
    expect(sent).toEqual([{ requestId: 'r1' }]);
  });

  it('sends with the chosen environment, and runs tests where there are some', async () => {
    window.localStorage.setItem('devapi.activeEnvironment.w1', 'e1');
    const environment = { id: 'e1', name: 'Test', variables: [], createdAt: '', updatedAt: '' };
    const { calls, sent } = open({
      [`GET ${WS}/environments`]: {
        body: { data: [{ id: 'e1', name: 'Test', variableCount: 0, updatedAt: '' }] },
      },
      [`GET ${WS}/environments/e1`]: { body: { data: environment } },
      [`GET ${WS}/requests/r1/assertions`]: {
        body: {
          data: [{ id: 'a1', type: 'status', operator: 'equals', expected: 201, enabled: true }],
        },
      },
      [`POST ${WS}/requests/r1/test`]: {
        body: {
          data: {
            execution: answer(200, {
              extractions: [{ variable: 'token', secret: true, status: 'saved' }],
            }),
            results: [{ assertionId: 'a1', status: 'failed', message: 'Expected status 201.' }],
            summary: { total: 1, passed: 0, failed: 1, errors: 0, skipped: 0 },
          },
        },
      },
    });
    await list();
    await waitFor(() =>
      expect((screen.getByLabelText('Environment') as HTMLSelectElement).value).toBe('e1'),
    );
    await pressRun(3);
    await finished();

    expect(calls.find((c) => c.path === `${WS}/requests/r1/test`)?.body).toEqual({
      environmentId: 'e1',
    });
    expect(sent).toEqual([
      { requestId: 'r2', environmentId: 'e1' },
      { requestId: 'r3', environmentId: 'e1' },
    ]);
    const login = await row('Log in');
    expect(login.getByText(/0 of 1 tests passed · Saved \{\{token\}\}/)).toBeTruthy();
    expect(login.getByText('Expected status 201.')).toBeTruthy();
  });

  it('stops at the first failure when asked', async () => {
    const { sent } = open();
    await list();
    fireEvent.click(screen.getByLabelText('Stop at the first failure'));
    await pressRun(3);
    await waitFor(() =>
      expect(result().textContent).toBe(
        'Stopped at the first failure. 1 passed, 1 failed, 1 not run.',
      ),
    );
    expect(sent).toHaveLength(2);
  });

  it('waits at the sending limit, and Stop ends the run while waiting', async () => {
    open({ [`POST ${WS}/executions`]: apiError(429, 'RATE_LIMITED', 'Too many attempts.') });
    await list();
    await pressRun(3);
    expect(await screen.findByText(/Waiting for the sending limit/)).toBeTruthy();
    // The list cannot be changed while it runs.
    expect(
      (screen.getByRole('checkbox', { name: 'Include Health' }) as HTMLInputElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() =>
      expect(result().textContent).toBe('Stopped. 0 passed, 0 failed, 3 not run.'),
    );
    expect(screen.queryByText(/Waiting for the sending limit/)).toBeNull();
  });

  it('says when sending is switched off, and does not keep trying', async () => {
    const { calls } = open({
      [`POST ${WS}/executions`]: apiError(
        503,
        'EXECUTION_DISABLED',
        'Sending requests is turned off on this server.',
      ),
    });
    await list();
    await pressRun(3);
    await waitFor(() =>
      expect(result().textContent).toMatch(/could not continue: Sending requests is turned/),
    );
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('says when the collection is gone', async () => {
    open({}, '/collections/nope/run');
    expect((await screen.findByRole('alert')).textContent).toMatch(/no longer exists/);
  });
});
