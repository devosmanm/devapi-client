import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import type { HistoryEntry } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };
const LIST = `GET ${WS}/history?limit=50`;

function entry(over: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: 'h1',
    savedRequestId: 'r1',
    requestName: 'List users',
    method: 'GET',
    url: 'https://api.example.com/users',
    outcome: 'response',
    statusCode: 200,
    durationMs: 120,
    responseBytes: 2048,
    bodyTruncated: false,
    errorCode: null,
    redirectCount: 0,
    createdAt: '2026-03-01T10:00:00.000Z',
    ...over,
  };
}

const page = (items: HistoryEntry[], nextCursor: string | null = null) => ({
  body: { data: { items, nextCursor } },
});

describe('history page', () => {
  it('is reachable from the header and lists runs with their outcome', async () => {
    mockApi({
      ...ME,
      [LIST]: page([
        entry(),
        entry({
          id: 'h2',
          savedRequestId: null,
          requestName: '',
          method: 'POST',
          url: 'http://10.0.0.1/admin',
          outcome: 'transport_error',
          statusCode: null,
          responseBytes: null,
          errorCode: 'BLOCKED_DESTINATION',
        }),
        entry({ id: 'h3', statusCode: 503, requestName: 'Flaky' }),
      ]),
    });
    renderApp('/dashboard');
    fireEvent.click(await screen.findByRole('link', { name: 'History' }));

    expect(await screen.findByRole('heading', { name: 'History' })).toBeTruthy();
    // A saved request links back to the editor.
    expect((await screen.findByRole('link', { name: 'List users' })).getAttribute('href')).toBe(
      '/requests/r1',
    );
    expect(screen.getByText('200')).toBeTruthy();
    expect(screen.getByText('Success')).toBeTruthy();
    expect(screen.getByText('503')).toBeTruthy();
    expect(screen.getByText('Server error')).toBeTruthy();
    // A request with no answer is visibly different from an HTTP error, and shows why.
    expect(screen.getByText('No response')).toBeTruthy();
    expect(screen.getByText('BLOCKED_DESTINATION')).toBeTruthy();
    expect(screen.getByText('http://10.0.0.1/admin')).toBeTruthy();
    expect(screen.getAllByText('2.0 KB')).toHaveLength(2);
  });

  it('says what history keeps and what it never keeps', async () => {
    mockApi({ ...ME, [LIST]: page([entry()]) });
    renderApp('/history');
    expect(await screen.findByText(/never keeps headers, bodies or query strings/)).toBeTruthy();
  });

  it('shows an empty state', async () => {
    mockApi({ ...ME, [LIST]: page([]) });
    renderApp('/history');
    expect(await screen.findByText(/Nothing here yet/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear history' })).toBeNull();
  });

  it('loads more with the cursor the server gave', async () => {
    const { calls } = mockApi({
      ...ME,
      [LIST]: page([entry({ id: 'h1', requestName: 'First page' })], 'cursor-2'),
      [`GET ${WS}/history?limit=50&cursor=cursor-2`]: page([
        entry({ id: 'h2', requestName: 'Second page' }),
      ]),
    });
    renderApp('/history');
    expect(await screen.findByText('First page')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Second page')).toBeTruthy();
    expect(screen.getByText('First page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(calls.map((c) => c.path)).toContain(`${WS}/history?limit=50&cursor=cursor-2`);
  });

  it('deletes one entry', async () => {
    let items = [
      entry({ id: 'h1', requestName: 'Keep me' }),
      entry({ id: 'h2', requestName: 'Drop me' }),
    ];
    const { calls } = mockApi({
      ...ME,
      [LIST]: () => page(items),
      [`DELETE ${WS}/history/h2`]: () => {
        items = items.filter((i) => i.id !== 'h2');
        return { status: 204 };
      },
    });
    renderApp('/history');
    await screen.findByText('Drop me');

    fireEvent.click(screen.getByRole('button', { name: /Delete history entry: GET Drop me/ }));
    await waitFor(() => expect(screen.queryByText('Drop me')).toBeNull());
    expect(screen.getByText('Keep me')).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE' && c.path === `${WS}/history/h2`)).toBe(true);
  });

  it('clears everything only after confirmation', async () => {
    let items = [entry()];
    const { calls } = mockApi({
      ...ME,
      [LIST]: () => page(items),
      [`DELETE ${WS}/history`]: () => {
        items = [];
        return { status: 204 };
      },
    });
    renderApp('/history');
    fireEvent.click(await screen.findByRole('button', { name: 'Clear history' }));

    // Cancel changes nothing.
    const group = screen.getByRole('group', { name: 'Confirm clearing history' });
    fireEvent.click(within(group).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    expect(await screen.findByText(/Nothing here yet/)).toBeTruthy();
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  });

  it('explains a failed load and can retry', async () => {
    let fail = true;
    mockApi({
      ...ME,
      [LIST]: () =>
        fail ? apiError(500, 'INTERNAL_ERROR', 'Something went wrong.') : page([entry()]),
    });
    renderApp('/history');
    expect(await screen.findByText('Could not load the history.')).toBeTruthy();

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('List users')).toBeTruthy();
  });
});

describe('history details popup', () => {
  const open = async (over: Partial<HistoryEntry> = {}) => {
    const mocks = mockApi({ ...ME, [LIST]: page([entry(over)]) });
    renderApp('/history');
    const button = await screen.findByRole('button', { name: /^Details of history entry:/ });
    fireEvent.click(button);
    return { ...mocks, dialog: within(screen.getByRole('dialog', { name: 'Request details' })) };
  };

  it('shows everything about one run, and changes nothing', async () => {
    const { dialog, calls } = await open({ redirectCount: 2 });
    expect(dialog.getByText('List users')).toBeTruthy();
    expect(dialog.getByText('https://api.example.com/users')).toBeTruthy();
    expect(dialog.getByText('200')).toBeTruthy();
    expect(dialog.getByText('120 ms')).toBeTruthy();
    expect(dialog.getByText('2.0 KB')).toBeTruthy();
    expect(dialog.getByText('Redirects').nextElementSibling?.textContent).toBe('2');
    expect(dialog.getByRole('link', { name: 'Open request' }).getAttribute('href')).toBe(
      '/requests/r1',
    );
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });

  it('explains a run with no response, and offers no link for an unsaved request', async () => {
    const { dialog } = await open({
      savedRequestId: null,
      requestName: '',
      outcome: 'transport_error',
      statusCode: null,
      responseBytes: null,
      errorCode: 'DNS_FAILED',
    });
    expect(dialog.getByText('Unsaved request')).toBeTruthy();
    expect(dialog.getByText('DNS_FAILED')).toBeTruthy();
    expect(dialog.queryByRole('link', { name: 'Open request' })).toBeNull();
  });

  it('says when a response was cut short', async () => {
    const { dialog } = await open({ bodyTruncated: true });
    expect(dialog.getByText(/cut short at the size limit/)).toBeTruthy();
  });

  it('closes with Close and with Escape, and focus goes back to the button', async () => {
    const { dialog } = await open();
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    const button = screen.getByRole('button', { name: /^Details of history entry:/ });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe('history filters', () => {
  const mixed = () =>
    mockApi({
      ...ME,
      [LIST]: page([
        entry({ id: 'h1', requestName: 'List users' }),
        entry({
          id: 'h2',
          requestName: 'Create order',
          method: 'POST',
          url: 'https://shop.example.com/orders',
        }),
        entry({
          id: 'h3',
          requestName: 'Blocked call',
          outcome: 'transport_error',
          statusCode: null,
          responseBytes: null,
          errorCode: 'BLOCKED_DESTINATION',
        }),
      ]),
    });

  it('filters by text and shows that a filter is active', async () => {
    mixed();
    renderApp('/history');
    await screen.findByText('List users');

    fireEvent.change(screen.getByLabelText('Filter history'), { target: { value: 'orders' } });
    expect(screen.getByText('Create order')).toBeTruthy();
    expect(screen.queryByText('List users')).toBeNull();
    expect(screen.getByText(/Showing 1 of 3 loaded entries/)).toBeTruthy();
  });

  it('separates HTTP responses from transport failures', async () => {
    mixed();
    renderApp('/history');
    await screen.findByText('List users');

    fireEvent.change(screen.getByLabelText('Result'), { target: { value: 'transport_error' } });
    expect(screen.getByText('Blocked call')).toBeTruthy();
    expect(screen.queryByText('List users')).toBeNull();

    fireEvent.change(screen.getByLabelText('Result'), { target: { value: 'response' } });
    expect(screen.queryByText('Blocked call')).toBeNull();
    expect(screen.getByText('List users')).toBeTruthy();
  });

  it('explains an empty result and clears the filters', async () => {
    mixed();
    renderApp('/history');
    await screen.findByText('List users');

    fireEvent.change(screen.getByLabelText('Filter history'), { target: { value: 'zzz' } });
    expect(screen.getByText('No matching entries')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0] as HTMLElement);
    expect(await screen.findByText('List users')).toBeTruthy();
    expect((screen.getByLabelText('Filter history') as HTMLInputElement).value).toBe('');
  });

  it('shows a safe message, without a retry, when access is refused', async () => {
    mockApi({ ...ME, [LIST]: apiError(403, 'FORBIDDEN', 'Not a member of this workspace.') });
    renderApp('/history');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/You do not have access to the history/);
    expect(within(alert).queryByRole('button', { name: 'Retry' })).toBeNull();
    // Nothing from the server's own message is repeated back.
    expect(alert.textContent).not.toMatch(/Not a member/);
  });
});
