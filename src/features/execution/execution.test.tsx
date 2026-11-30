import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import { SECRET_MASK, type SavedRequest } from '../requests/types';
import type { ExecutionResult } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';
const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

const saved: SavedRequest = {
  id: 'r1',
  collectionId: 'c1',
  folderId: null,
  name: 'List users',
  method: 'GET',
  urlTemplate: 'https://api.example.com/users',
  description: null,
  config: {
    queryParams: [{ key: 'page', value: '1', enabled: true }],
    headers: [{ key: 'Accept', value: 'application/json', enabled: true }],
    body: { type: 'none' },
  },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function answer(over: Partial<NonNullable<ExecutionResult['response']>> = {}): ExecutionResult {
  return {
    outcome: 'response',
    durationMs: 123,
    redirects: [],
    response: {
      statusCode: 200,
      statusText: 'OK',
      headers: [
        { name: 'Content-Type', value: 'application/json' },
        { name: 'X-Trace', value: 'abc' },
      ],
      contentType: 'application/json',
      bodyText: '{"users":[{"id":1}]}',
      bodyIsBinary: false,
      bodyTruncated: false,
      sizeBytes: 20,
      finalUrl: 'https://api.example.com/users',
      ...over,
    },
  };
}

function openSaved(
  result: ExecutionResult | ReturnType<typeof apiError> = {
    ...answer(),
  } as ExecutionResult,
  request: SavedRequest = saved,
) {
  const reply = 'outcome' in result ? { body: { data: result } } : result;
  const mocks = mockApi({
    ...ME,
    [`GET ${WS}/requests/r1`]: { body: { data: request } },
    [`POST ${WS}/executions`]: reply,
  });
  renderApp('/requests/r1');
  return mocks;
}

const sendButton = () => screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
async function send() {
  await screen.findByDisplayValue('List users');
  fireEvent.click(sendButton());
}
const executionBody = (calls: { method: string; path: string; body: unknown }[]) =>
  calls.find((c) => c.path === `${WS}/executions`)?.body as Record<string, unknown>;

describe('sending a request', () => {
  it('sends what is in the editor together with the saved request id, and shows the response', async () => {
    const { calls } = openSaved();
    await send();

    expect(await screen.findByText('200 OK')).toBeTruthy();
    expect(screen.getByText('Success')).toBeTruthy();
    expect(screen.getByText('Time: 123 ms')).toBeTruthy();
    expect(screen.getByText('Size: 20 B')).toBeTruthy();
    // JSON is shown formatted.
    expect(screen.getByLabelText('Response body').textContent).toBe(
      JSON.stringify({ users: [{ id: 1 }] }, null, 2),
    );
    expect(executionBody(calls)).toEqual({
      request: { method: 'GET', urlTemplate: saved.urlTemplate, config: saved.config },
      requestId: 'r1',
    });
  });

  it('sends unsaved edits, not the saved version', async () => {
    const { calls } = openSaved();
    fireEvent.change(await screen.findByLabelText('URL'), {
      target: { value: 'https://api.example.com/other' },
    });
    fireEvent.click(sendButton());
    await screen.findByText('200 OK');

    expect((executionBody(calls)['request'] as { urlTemplate: string }).urlTemplate).toBe(
      'https://api.example.com/other',
    );
    expect(screen.getByText(/Send uses the edits in this tab, saved or not/)).toBeTruthy();
  });

  it('can send a request that is not saved yet, without a saved request id', async () => {
    const { calls } = mockApi({
      ...ME,
      [`POST ${WS}/executions`]: { body: { data: answer() } },
    });
    renderApp('/requests/new?collectionId=c1');
    const button = await screen.findByRole('button', { name: 'Send' });
    expect((button as HTMLButtonElement).disabled).toBe(true); // no URL yet

    fireEvent.change(screen.getByLabelText('URL'), {
      target: { value: 'https://api.example.com/x' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');

    expect(executionBody(calls)).not.toHaveProperty('requestId');
  });

  it('sends with Ctrl+Enter', async () => {
    const { calls } = openSaved();
    fireEvent.keyDown(await screen.findByLabelText('URL'), { key: 'Enter', ctrlKey: true });
    await screen.findByText('200 OK');
    expect(calls.filter((c) => c.path === `${WS}/executions`)).toHaveLength(1);
  });

  it('does not send while the form has a problem the server would refuse', async () => {
    openSaved();
    fireEvent.click(await screen.findByRole('tab', { name: /Headers/ }));
    fireEvent.change(screen.getByLabelText('Header name 1'), { target: { value: 'Bad Name' } });
    expect(sendButton().disabled).toBe(true);
  });
});

describe('the result', () => {
  it('shows a 404 as the other server’s answer, not as a failure', async () => {
    openSaved(
      answer({
        statusCode: 404,
        statusText: 'Not Found',
        bodyText: 'nope',
        contentType: 'text/plain',
      }),
    );
    await send();
    expect(await screen.findByText('404 Not Found')).toBeTruthy();
    expect(screen.getByText('Client error')).toBeTruthy();
    expect(screen.queryByText('No response received')).toBeNull();
    expect(screen.getByLabelText('Response body').textContent).toBe('nope');
  });

  it('shows a transport error apart from HTTP statuses, with the reason and no status', async () => {
    openSaved({
      outcome: 'transport_error',
      durationMs: 5,
      redirects: [],
      transportError: { code: 'BLOCKED_DESTINATION', message: 'This destination is not allowed.' },
    });
    await send();

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('No response received')).toBeTruthy();
    expect(within(alert).getByText('This destination is not allowed.')).toBeTruthy();
    expect(within(alert).getByText('BLOCKED_DESTINATION')).toBeTruthy();
    expect(screen.queryByText(/Client error|Server error|Success/)).toBeNull();
  });

  it('shows the body as text: HTML and scripts from the other server are never rendered', async () => {
    const hostile =
      '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script><b>hi</b>';
    const { container } = (() => {
      openSaved(answer({ bodyText: hostile, contentType: 'text/html' }));
      return { container: document.body };
    })();
    await send();
    await screen.findByText('200 OK');

    expect(screen.getByLabelText('Response body').textContent).toBe(hostile);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('pre b')).toBeNull();
    expect((window as unknown as Record<string, unknown>)['__pwned']).toBeUndefined();
  });

  it('switches between Pretty and Raw for JSON, and offers neither for other types', async () => {
    openSaved(answer({ bodyText: '{"a":1}' }));
    await send();
    await screen.findByText('200 OK');
    expect(screen.getByLabelText('Response body').textContent).toBe('{\n  "a": 1\n}');
    fireEvent.click(screen.getByRole('button', { name: 'Raw' }));
    expect(screen.getByLabelText('Response body').textContent).toBe('{"a":1}');
    fireEvent.click(screen.getByRole('button', { name: 'Pretty' }));
    expect(screen.getByLabelText('Response body').textContent).toBe('{\n  "a": 1\n}');
  });

  it('does not offer Pretty for text that is not JSON', async () => {
    openSaved(answer({ bodyText: 'plain words', contentType: 'text/plain' }));
    await send();
    await screen.findByText('200 OK');
    expect(screen.queryByRole('button', { name: 'Pretty' })).toBeNull();
    expect(screen.getByLabelText('Response body').textContent).toBe('plain words');
  });

  it('lists the response headers in a table', async () => {
    openSaved();
    await send();
    await screen.findByText('200 OK');
    fireEvent.click(screen.getByRole('tab', { name: /Headers \(2\)/ }));
    const table = screen.getByRole('table', { name: 'Response headers' });
    expect(within(table).getByText('X-Trace')).toBeTruthy();
    expect(within(table).getByText('abc')).toBeTruthy();
  });

  it('says so when a response was cut at the size limit, is binary, or is empty', async () => {
    openSaved(answer({ bodyTruncated: true, bodyText: 'partial', contentType: 'text/plain' }));
    await send();
    expect(await screen.findByText(/larger than the limit/)).toBeTruthy();
    // It is also flagged in the summary, whichever tab is open.
    expect(screen.getByText(/Truncated/)).toBeTruthy();
    cleanup();

    openSaved(
      answer({ bodyText: null, bodyIsBinary: true, contentType: 'image/png', sizeBytes: 2048 }),
    );
    await send();
    expect(await screen.findByText(/Binary content \(2.0 KB\) is not shown/)).toBeTruthy();
    cleanup();

    openSaved(answer({ bodyText: '', contentType: 'text/plain', sizeBytes: 0 }));
    await send();
    expect(await screen.findByText('The response has no body.')).toBeTruthy();
  });

  it('lists redirects that were followed', async () => {
    openSaved({
      ...answer(),
      redirects: [{ statusCode: 302, url: 'https://api.example.com/new' }],
    });
    await send();
    expect(await screen.findByText('Followed 1 redirect')).toBeTruthy();
    expect(screen.getByText(/302 → https:\/\/api.example.com\/new/)).toBeTruthy();
  });

  it('confirms when the body was copied, and says when it could not be', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    openSaved(answer({ bodyText: 'abc', contentType: 'text/plain' }));
    await send();
    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith('abc');

    writeText.mockRejectedValue(new Error('denied'));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Could not copy')).toBeTruthy();
  });
});

describe('when the request could not be sent', () => {
  it('shows the server’s message and field details', async () => {
    openSaved(
      apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'request.urlTemplate', message: 'Too long.' },
      ]),
    );
    await send();
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Could not send the request')).toBeTruthy();
    expect(within(alert).getByText('The request is invalid.')).toBeTruthy();
    expect(within(alert).getByText('request.urlTemplate: Too long.')).toBeTruthy();
  });

  it('explains rate limits and a switched-off server in the server’s words', async () => {
    openSaved(apiError(429, 'RATE_LIMITED', 'Too many requests are already running.'));
    await send();
    expect(await screen.findByText('Too many requests are already running.')).toBeTruthy();
    cleanup();

    openSaved(
      apiError(503, 'EXECUTION_DISABLED', 'Sending requests is turned off on this server.'),
    );
    await send();
    expect(await screen.findByText(/turned off on this server/)).toBeTruthy();
  });

  it('keeps the editor as it was when the app cannot reach its own server', async () => {
    mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
    }); // the executions route is not mocked: the fake fetch rejects like a network failure
    renderApp('/requests/r1');
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Edited' } });
    fireEvent.click(sendButton());
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Edited');
  });

  it('can be cancelled while it is running', async () => {
    const mocks = mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: saved } },
    });
    const baseFetch = globalThis.fetch;
    let aborted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn((path: string, init?: RequestInit) => {
        if (path !== `${WS}/executions`) return baseFetch(path, init);
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );
    expect(mocks.calls).toBeDefined();
    renderApp('/requests/r1');
    await screen.findByDisplayValue('List users');
    fireEvent.click(sendButton());

    expect(await screen.findByText('Sending…')).toBeTruthy();
    // Both Cancel buttons (next to the URL and in the response area) stop it.
    const cancel = screen.getAllByRole('button', { name: 'Cancel' })[0]!;
    fireEvent.click(cancel);

    expect(await screen.findByText('Request cancelled.')).toBeTruthy();
    expect(aborted).toBe(true);
    await waitFor(() => expect(screen.queryByText('Sending…')).toBeNull());
    expect(sendButton().disabled).toBe(false);
  });
});

describe('stored credentials', () => {
  const withSecret: SavedRequest = {
    ...saved,
    config: {
      ...saved.config,
      headers: [
        { key: 'Authorization', value: SECRET_MASK, enabled: true, secretId: 's-1' },
        { key: 'Accept', value: 'application/json', enabled: true },
      ],
    },
  };

  async function openHeaders() {
    const mocks = mockApi({
      ...ME,
      [`GET ${WS}/requests/r1`]: { body: { data: withSecret } },
      [`POST ${WS}/executions`]: { body: { data: answer() } },
      [`PATCH ${WS}/requests/r1`]: ({ body }) => ({
        body: {
          data: { ...withSecret, ...(body as object), updatedAt: '2026-02-02T00:00:00.000Z' },
        },
      }),
    });
    renderApp('/requests/r1');
    await screen.findByDisplayValue('List users');
    fireEvent.click(screen.getByRole('tab', { name: /Headers/ }));
    return mocks;
  }

  it('shows a stored credential as a hidden, read-only field, never as text', async () => {
    await openHeaders();
    const field = screen.getByLabelText('Header value 1 (stored securely)') as HTMLInputElement;
    expect(field.type).toBe('password');
    expect(field.readOnly).toBe(true);
    expect(screen.getByText('Stored securely')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Replace header value 1' })).toBeTruthy();
    // The other header is an ordinary editable row.
    expect((screen.getByLabelText('Header value 2') as HTMLInputElement).readOnly).toBe(false);
  });

  it('sends the row exactly as received so the server can use the stored value', async () => {
    const { calls } = await openHeaders();
    fireEvent.click(sendButton());
    await screen.findByText('200 OK');
    const request = executionBody(calls)['request'] as { config: { headers: unknown[] } };
    expect(request.config.headers[0]).toEqual({
      key: 'Authorization',
      value: SECRET_MASK,
      enabled: true,
      secretId: 's-1',
    });
    expect(executionBody(calls)['requestId']).toBe('r1');
  });

  it('keeps the stored credential when other settings are saved', async () => {
    const { calls } = await openHeaders();
    fireEvent.click(screen.getByRole('tab', { name: /Settings/ }));
    fireEvent.change(screen.getByLabelText(/Timeout/), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    const patch = calls.find((c) => c.method === 'PATCH')!.body as {
      config: { headers: unknown[] };
    };
    expect(patch.config.headers[0]).toMatchObject({ value: SECRET_MASK, secretId: 's-1' });
  });

  it('lets the user replace it: the field becomes empty and editable, and the old id is dropped', async () => {
    const { calls } = await openHeaders();
    fireEvent.click(screen.getByRole('button', { name: 'Replace header value 1' }));

    const field = screen.getByLabelText('Header value 1') as HTMLInputElement;
    expect(field.readOnly).toBe(false);
    expect(field.value).toBe('');
    fireEvent.change(field, { target: { value: 'Bearer NEW' } });
    fireEvent.click(sendButton());
    await screen.findByText('200 OK');

    const request = executionBody(calls)['request'] as { config: { headers: object[] } };
    expect(request.config.headers[0]).toEqual({
      key: 'Authorization',
      value: 'Bearer NEW',
      enabled: true,
    });
  });
});

describe('response panel states', () => {
  it('starts with a helpful empty state', async () => {
    openSaved();
    await screen.findByDisplayValue('List users');
    expect(screen.getByText('No response yet')).toBeTruthy();
    expect(screen.getByText(/Shortcut: Ctrl\+Enter/)).toBeTruthy();
  });

  it('labels an HTTP response, and keeps the response when collapsed and expanded', async () => {
    openSaved();
    await send();
    await screen.findByText('200 OK');
    expect(screen.getByText('HTTP response')).toBeTruthy();
    expect(screen.queryByText('Transport failure')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse response' }));
    const toggle = screen.getByRole('button', { name: 'Expand response' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByLabelText('Response body').closest('[hidden]')).toBeTruthy();

    fireEvent.click(toggle);
    expect(screen.getByLabelText('Response body').closest('[hidden]')).toBeNull();
    expect(screen.getByLabelText('Response body').textContent).toContain('"users"');
  });

  it('labels a transport failure so it is not mistaken for an HTTP status', async () => {
    openSaved({
      outcome: 'transport_error',
      durationMs: 5,
      redirects: [],
      transportError: { code: 'BLOCKED_DESTINATION', message: 'This destination is not allowed.' },
    } as ExecutionResult);
    await send();
    expect(await screen.findByText('Transport failure')).toBeTruthy();
    expect(screen.queryByText('HTTP response')).toBeNull();
    expect(screen.getByText(/there is no HTTP status/)).toBeTruthy();
  });
});

describe('response: cookies, info, line numbers', () => {
  it('shows the Body, Headers and Cookies tabs, with the cookie count', async () => {
    openSaved(
      answer({
        headers: [{ name: 'Set-Cookie', value: 'session=[REDACTED]; Path=/; HttpOnly' }],
      }),
    );
    await send();
    await screen.findByText('200 OK');
    const tabs = within(screen.getByRole('tablist', { name: 'Response details' }));
    expect(tabs.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Body',
      'Headers (1)',
      'Cookies (1)',
    ]);
  });

  it('lists the cookie names and attributes the server sent, with no way to reveal values', async () => {
    openSaved(
      answer({
        headers: [
          { name: 'Content-Type', value: 'application/json' },
          { name: 'Set-Cookie', value: 'session=[REDACTED]; Path=/; HttpOnly' },
          { name: 'Set-Cookie', value: 'theme=[REDACTED]; Comment=<b>dark</b>; Secure' },
        ],
      }),
    );
    await send();
    await screen.findByText('200 OK');

    fireEvent.click(screen.getByRole('tab', { name: 'Cookies (2)' }));
    const table = screen.getByRole('table', { name: 'Cookies set by the response' });
    expect(within(table).getByText('session')).toBeTruthy();
    expect(within(table).getByText('Path=/; HttpOnly')).toBeTruthy();
    expect(within(table).getAllByText('[REDACTED]')).toHaveLength(2);
    expect(screen.getByText(/removed by the server and never sent to your browser/)).toBeTruthy();
    // There is no control that could show a value: the browser never has one.
    expect(screen.queryByRole('button', { name: /Show values|Hide values/ })).toBeNull();
    // Markup in an attribute is text, never an element.
    expect(within(table).getByText(/<b>dark<\/b>/)).toBeTruthy();
    expect(table.querySelector('b')).toBeNull();
  });

  it('says so when the response set no cookies', async () => {
    openSaved();
    await send();
    await screen.findByText('200 OK');
    fireEvent.click(screen.getByRole('tab', { name: 'Cookies (0)' }));
    expect(screen.getByText('This response did not set any cookies.')).toBeTruthy();
  });

  it('says on the Headers tab when the server removed credential values', async () => {
    openSaved(
      answer({
        headers: [
          { name: 'Content-Type', value: 'application/json' },
          { name: 'Set-Cookie', value: 'session=[REDACTED]; Path=/' },
          { name: 'WWW-Authenticate', value: '[REDACTED]' },
        ],
      }),
    );
    await send();
    await screen.findByText('200 OK');
    fireEvent.click(screen.getByRole('tab', { name: /Headers \(3\)/ }));
    const table = screen.getByRole('table', { name: 'Response headers' });
    expect(within(table).getByText('session=[REDACTED]; Path=/')).toBeTruthy();
    expect(within(table).getByText('WWW-Authenticate')).toBeTruthy();
    expect(
      screen.getByText(/Values of credential headers .* are removed by the server/),
    ).toBeTruthy();
  });

  it('does not offer an Info tab', async () => {
    openSaved();
    await send();
    await screen.findByText('200 OK');
    expect(screen.queryByRole('tab', { name: 'Info' })).toBeNull();
  });

  it('numbers the lines and colours JSON without changing the text', async () => {
    openSaved();
    await send();
    await screen.findByText('200 OK');

    const body = screen.getByLabelText('Response body');
    const pretty = JSON.stringify({ users: [{ id: 1 }] }, null, 2);
    expect(body.textContent).toBe(pretty);

    const region = screen.getByRole('region', { name: 'Scrollable response body' });
    const gutter = region.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(gutter.textContent).toBe(
      Array.from({ length: pretty.split('\n').length }, (_, i) => i + 1).join('\n'),
    );
    // keys and numbers are coloured by class, so the colour is not the only information
    expect(body.querySelector('.text-code-key')?.textContent).toBe('"users"');
    expect(body.querySelector('.text-code-number')?.textContent).toBe('1');
  });

  it('shows a non-JSON body as plain numbered text', async () => {
    openSaved(answer({ contentType: 'text/plain', bodyText: 'line one\nline two' }));
    await send();
    await screen.findByText('200 OK');
    const body = screen.getByLabelText('Response body');
    expect(body.textContent).toBe('line one\nline two');
    expect(
      body.querySelector('[class*="text-code-"]:not(.text-code-brace):not(.text-code-punct)'),
    ).toBeNull();
  });

  it('moves between response tabs with the arrow keys', async () => {
    openSaved();
    await send();
    await screen.findByText('200 OK');
    const tabs = within(screen.getByRole('tablist', { name: 'Response details' }));
    const body = tabs.getByRole('tab', { name: 'Body' });
    body.focus();
    fireEvent.keyDown(body, { key: 'ArrowRight' });
    const headers = screen.getByRole('tab', { name: /Headers \(2\)/ });
    expect(headers.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(headers);
    fireEvent.keyDown(headers, { key: 'End' });
    expect(tabs.getByRole('tab', { name: 'Cookies (0)' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' });
    expect(body.getAttribute('aria-selected')).toBe('true');
  });
});
