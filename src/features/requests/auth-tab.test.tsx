import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';
import { SECRET_MASK, type RequestAuth, type SavedRequest } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const WS = '/api/v1/workspaces/w1';

const saved = (over: Partial<SavedRequest> = {}): SavedRequest => ({
  id: 'r1',
  collectionId: 'c1',
  folderId: null,
  name: 'Secured call',
  method: 'GET',
  urlTemplate: 'https://api.example.test/me',
  description: null,
  config: { queryParams: [], headers: [], body: { type: 'none' } },
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});
const withAuth = (auth: RequestAuth, over: Partial<SavedRequest> = {}) =>
  saved({ config: { queryParams: [], headers: [], body: { type: 'none' }, auth }, ...over });
const STORED: RequestAuth = { type: 'bearer', token: { value: SECRET_MASK, secretId: 'sec-1' } };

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
    finalUrl: 'https://api.example.test/me',
  },
};

function maskTypedCredentials(config: SavedRequest['config']): SavedRequest['config'] {
  const { auth } = config;
  if (!auth || auth.type === 'none') return config;
  const mask = (field: { value: string; secretId?: string }) =>
    field.value === '' || field.value === SECRET_MASK || /^\{\{.*\}\}$/.test(field.value)
      ? field
      : { value: SECRET_MASK, secretId: 'sec-new' };
  const masked: RequestAuth =
    auth.type === 'bearer'
      ? { ...auth, token: mask(auth.token) }
      : auth.type === 'basic'
        ? { ...auth, password: mask(auth.password) }
        : { ...auth, value: mask(auth.value) };
  return { ...config, auth: masked };
}

function open(request: SavedRequest = saved()) {
  let current = request;
  const mocks = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/requests/r1`]: () => ({ body: { data: current } }),
    [`PATCH ${WS}/requests/r1`]: ({ body }: { body: unknown }) => {
      const changes = body as { config?: SavedRequest['config'] };
      // Like the real server: a typed credential comes back only as the mask and an id.
      current = {
        ...current,
        ...changes,
        ...(changes.config ? { config: maskTypedCredentials(changes.config) } : {}),
        updatedAt: '2026-02-02T00:00:00.000Z',
      };
      return { body: { data: current } };
    },
    [`POST ${WS}/executions`]: { body: { data: execution } },
  });
  renderApp('/requests/r1');
  return mocks;
}

const openAuth = async () => {
  await screen.findByLabelText('Name');
  fireEvent.click(screen.getByRole('tab', { name: /^Auth/ }));
};
const chooseType = (label: string) => fireEvent.click(screen.getByLabelText(label));
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));
const saveButton = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
const patchConfig = (calls: { method: string; body: unknown }[]) =>
  (calls.find((c) => c.method === 'PATCH')?.body as { config: Record<string, unknown> }).config;
const patched = (calls: { method: string }[]) =>
  waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));

describe('Auth tab', () => {
  it('sits between Headers and Body, and starts with None', async () => {
    open();
    await openAuth();
    const names = within(screen.getByRole('tablist', { name: 'Request configuration' }))
      .getAllByRole('tab')
      .map((tab) => tab.textContent?.replace(/\(.*\)/, '').trim());
    expect(names).toEqual([
      'Params',
      'Headers',
      'Auth',
      'Body',
      'Save values',
      'Settings',
      'Tests',
    ]);
    expect((screen.getByLabelText('None') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/Nothing is sent until you do/)).toBeTruthy();
  });

  it('adds nothing until a type is chosen: saving is not even offered', async () => {
    open();
    await openAuth();
    expect(saveButton().disabled).toBe(true);
  });
});

describe('Bearer token', () => {
  it('saves the structured setting, and writes no Authorization header', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('Bearer token');
    expect(screen.getByRole('tab', { name: /^Auth\s*\(1\)/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'abc.def.ghi' } });
    save();

    await patched(calls);
    const config = patchConfig(calls);
    expect(config['auth']).toEqual({ type: 'bearer', token: { value: 'abc.def.ghi' } });
    expect(config['headers']).toEqual([]);
  });

  it('hides the token until asked', async () => {
    open();
    await openAuth();
    chooseType('Bearer token');
    const field = screen.getByLabelText('Token') as HTMLInputElement;
    expect(field.type).toBe('password');
    fireEvent.click(screen.getByLabelText('Show token'));
    expect(field.type).toBe('text');
    fireEvent.click(screen.getByLabelText('Show token'));
    expect(field.type).toBe('password');
  });

  it('accepts a variable, which is not a secret', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('Bearer token');
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: '{{apiToken}}' } });
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual({
      type: 'bearer',
      token: { value: '{{apiToken}}' },
    });
  });

  it('removes the setting when None is chosen again', async () => {
    const { calls } = open(withAuth({ type: 'bearer', token: { value: '{{apiToken}}' } }));
    await openAuth();
    expect((screen.getByLabelText('Bearer token') as HTMLInputElement).checked).toBe(true);
    chooseType('None');
    save();
    await patched(calls);
    expect(Object.keys(patchConfig(calls)).sort()).toEqual(['body', 'headers', 'queryParams']);
  });

  it('warns about an empty token, but still allows saving a draft', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('Bearer token');
    expect(screen.getByText(/Enter the token before sending/)).toBeTruthy();
    expect(saveButton().disabled).toBe(false);
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual({ type: 'bearer', token: { value: '' } });
  });
});

describe('Basic authentication', () => {
  it('saves the username in the clear and the password as a credential', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('Basic');
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'ada' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'p:ass word' } });
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual({
      type: 'basic',
      username: 'ada',
      password: { value: 'p:ass word' },
    });
  });

  it('refuses a username with a colon and blocks saving', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('Basic');
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'a:b' } });
    expect(await screen.findByText(/A Basic username cannot contain a colon/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('API key', () => {
  it('goes in a header by default and can go in a query parameter', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('API key');
    fireEvent.change(screen.getByLabelText('Key name'), { target: { value: 'X-Partner-Key' } });
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'K-1' } });
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual({
      type: 'apiKey',
      in: 'header',
      name: 'X-Partner-Key',
      value: { value: 'K-1' },
    });
  });

  it('can add the key to the query string', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('API key');
    fireEvent.change(screen.getByLabelText('Add to'), { target: { value: 'query' } });
    fireEvent.change(screen.getByLabelText('Key name'), { target: { value: 'api_key' } });
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'K-2' } });
    expect(screen.getByText(/not kept in the history/)).toBeTruthy();
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual({
      type: 'apiKey',
      in: 'query',
      name: 'api_key',
      value: { value: 'K-2' },
    });
  });

  it('checks the name', async () => {
    open();
    await openAuth();
    chooseType('API key');
    expect(await screen.findByText(/Error: Enter a name/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Key name'), { target: { value: 'Bad Name' } });
    expect(await screen.findByText(/not a valid header name/)).toBeTruthy();
    // The same name is fine as a query parameter.
    fireEvent.change(screen.getByLabelText('Add to'), { target: { value: 'query' } });
    expect(screen.queryByText(/not a valid header name/)).toBeNull();
  });
});

describe('a credential the server holds', () => {
  it('says it is stored and never shows its text', async () => {
    open(withAuth(STORED));
    await openAuth();
    const field = screen.getByLabelText('Token (stored securely)') as HTMLInputElement;
    expect(field.type).toBe('password');
    expect(field.readOnly).toBe(true);
    expect(screen.getByText('Stored securely')).toBeTruthy();
    // There is nothing to show: the browser never had the text.
    expect(screen.queryByLabelText('Show token')).toBeNull();
  });

  it('keeps it when something else is saved: the mask and its id go back unchanged', async () => {
    const { calls } = open(withAuth(STORED));
    await openAuth();
    fireEvent.click(screen.getByRole('tab', { name: /Settings/ }));
    fireEvent.change(screen.getByLabelText(/Timeout/), { target: { value: '5000' } });
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual(STORED);
  });

  it('replaces it with a new value that carries no stored id', async () => {
    const { calls } = open(withAuth(STORED));
    await openAuth();
    fireEvent.click(screen.getByRole('button', { name: 'Replace token' }));
    expect((screen.getByLabelText('Token') as HTMLInputElement).value).toBe('');
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'NEW-SECRET' } });
    save();
    await patched(calls);
    expect(patchConfig(calls)['auth']).toEqual({ type: 'bearer', token: { value: 'NEW-SECRET' } });
    // After saving it is stored securely again, and the typed text is gone from the page. (The
    // form reloads from the server after a save and starts on its first tab.)
    fireEvent.click(await screen.findByRole('tab', { name: /^Auth/ }));
    expect(await screen.findByLabelText('Token (stored securely)')).toBeTruthy();
    expect(document.body.innerHTML).not.toContain('NEW-SECRET');
  });

  it('can be removed by choosing None', async () => {
    const { calls } = open(withAuth(STORED));
    await openAuth();
    chooseType('None');
    save();
    await patched(calls);
    expect(patchConfig(calls)).not.toHaveProperty('auth');
  });

  it('is sent with the request as the mask plus its id, together with the saved request id', async () => {
    const { calls } = open(withAuth(STORED));
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('200 OK');
    const body = calls.find((c) => c.method === 'POST' && c.path === `${WS}/executions`)?.body as {
      request: { config: { auth: unknown } };
      requestId: string;
    };
    expect(body.request.config.auth).toEqual(STORED);
    expect(body.requestId).toBe('r1');
  });

  it('shows the server’s message when a stored credential cannot be used', async () => {
    mockApi({
      'GET /api/v1/auth/me': { body: { data: SESSION } },
      [`GET ${WS}/requests/r1`]: { body: { data: withAuth(STORED) } },
      [`POST ${WS}/executions`]: apiError(
        409,
        'CONFLICT',
        'A saved credential could not be read. Enter it again and save the request.',
        [
          {
            field: 'config.auth.token.value',
            message: 'This saved value could not be read. Enter it again.',
          },
        ],
      ),
    });
    renderApp('/requests/r1');
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/A saved credential could not be read/)).toBeTruthy();
  });
});

describe('an Authorization header typed in Headers', () => {
  const legacy = () =>
    saved({
      config: {
        queryParams: [],
        headers: [{ key: 'Authorization', value: 'Bearer typed', enabled: true }],
        body: { type: 'none' },
      },
    });

  it('is explained, and counted on the tab', async () => {
    open(legacy());
    await openAuth();
    expect(screen.getByText(/sets an Authorization header in Headers/)).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Auth\s*\(1\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show Headers' }));
    expect(screen.getByLabelText('Header name 1')).toBeTruthy();
  });

  it('conflicts with a chosen type, which blocks saving until one of them is removed', async () => {
    const { calls } = open(legacy());
    await openAuth();
    chooseType('Bearer token');
    expect(await screen.findByText(/Authorization header is also set in Headers/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

    chooseType('None');
    expect(saveButton().disabled).toBe(true); // nothing changed from the saved version
  });
});

describe('plain HTTP warning', () => {
  it('warns when credentials would be sent over http to a remote host', async () => {
    open(
      withAuth(
        { type: 'bearer', token: { value: '{{t}}' } },
        { urlTemplate: 'http://api.example.test/me' },
      ),
    );
    await openAuth();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/only sends these credentials over/)).toBeTruthy();
  });

  it('does not warn for https, for this machine, or without credentials', async () => {
    for (const [auth, url] of [
      [{ type: 'bearer', token: { value: '{{t}}' } }, 'https://api.example.test/me'],
      [{ type: 'bearer', token: { value: '{{t}}' } }, 'http://localhost:3000/me'],
      [undefined, 'http://api.example.test/me'],
    ] as [RequestAuth | undefined, string][]) {
      open(auth ? withAuth(auth, { urlTemplate: url }) : saved({ urlTemplate: url }));
      await openAuth();
      expect(screen.queryByText(/only sends these credentials over/)).toBeNull();
      cleanup();
    }
  });
});

describe('what the browser keeps', () => {
  it('never writes a typed credential to browser storage', async () => {
    const { calls } = open();
    await openAuth();
    chooseType('Basic');
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'ada' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'TYPED-PASSWORD' } });
    save();
    await patched(calls);
    const everything = JSON.stringify([
      Object.entries(window.localStorage),
      Object.entries(window.sessionStorage),
    ]);
    expect(everything).not.toContain('TYPED-PASSWORD');
  });
});
