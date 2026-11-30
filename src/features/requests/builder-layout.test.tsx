import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, SESSION } from '../../test/render-app';
import type { CollectionNode } from '../collections';
import { SECRET_MASK, type SavedRequest } from './types';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const WS = '/api/v1/workspaces/w1';

const saved: SavedRequest = {
  id: 'r1',
  collectionId: 'c1',
  folderId: 'f1',
  name: 'Refresh token',
  method: 'POST',
  urlTemplate: 'https://api.example.test/token',
  description: null,
  config: { queryParams: [], headers: [], body: { type: 'none' } },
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
    requests: [],
    folders: [
      {
        id: 'f1',
        name: 'Auth',
        sortOrder: 0,
        folders: [],
        requests: [{ id: 'r1', name: 'Refresh token', method: 'POST', sortOrder: 0 }],
      },
    ],
  },
];

function open(request: SavedRequest = saved) {
  mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/collections`]: { body: { data: tree } },
    [`GET ${WS}/requests/${request.id}`]: { body: { data: request } },
  });
  renderApp(`/requests/${request.id}`);
}

describe('request builder layout', () => {
  it('shows where the request lives and keeps method, URL, Send and Save together', async () => {
    open();
    await screen.findByLabelText('Name');

    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Users API' }).getAttribute('href')).toBe(
      '/collections/c1',
    );
    expect(within(crumbs).getByRole('link', { name: 'Auth' }).getAttribute('href')).toBe(
      '/folders/f1',
    );
    expect(within(crumbs).getByText('Refresh token').getAttribute('aria-current')).toBe('page');

    const bar = screen.getByRole('region', { name: 'Request bar' });
    expect(within(bar).getByLabelText('Method')).toBeTruthy();
    expect(within(bar).getByLabelText('URL')).toBeTruthy();
    expect(within(bar).getByLabelText('Environment')).toBeTruthy();
    // Save is a separate action from Send, and sits in the header, not in the bar.
    expect(within(bar).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('shows Saved, then Unsaved changes after an edit', async () => {
    open();
    await screen.findByLabelText('Name');
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Renamed' } });
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();
  });

  it('keeps the description tucked away but reachable, and open when it has text', async () => {
    open({ ...saved, description: 'Swaps a refresh token' });
    await screen.findByLabelText('Name');
    const details = screen.getByText('Description', { selector: 'summary' }).closest('details');
    expect(details?.open).toBe(true);
    expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe(
      'Swaps a refresh token',
    );
  });

  it('moves between configuration tabs with the arrow keys', async () => {
    open();
    await screen.findByLabelText('Name');
    const params = screen.getByRole('tab', { name: /Params/ });
    expect(params.getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('tab', { name: /Headers/ }).getAttribute('tabindex')).toBe('-1');

    params.focus();
    fireEvent.keyDown(params, { key: 'ArrowRight' });
    const headers = screen.getByRole('tab', { name: /Headers/ });
    expect(headers.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(headers);

    // The last tab is Tests (only a saved request has one).
    fireEvent.keyDown(headers, { key: 'End' });
    expect(screen.getByRole('tab', { name: /Tests/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tab', { name: /Tests/ }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /Params/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('says why Send is unavailable', async () => {
    open({ ...saved, urlTemplate: '' });
    await screen.findByLabelText('Name');
    expect(await screen.findByText('Enter a URL to send the request.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' })).toHaveProperty('disabled', true);
  });
});

// The unsaved-changes dialog is now the "close tab" question; see request-tabs.test.tsx.

describe('accessible validation', () => {
  it('ties a row message to both of its inputs, and the name error to the name field', async () => {
    open();
    await screen.findByLabelText('Name');

    fireEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
    fireEvent.change(screen.getByLabelText('Parameter value 1'), { target: { value: 'x' } });

    const message = screen.getByText(/This row has a value but no name/);
    const container = message.parentElement as HTMLElement;
    expect(container.id).toBeTruthy();
    expect(screen.getByLabelText('Parameter name 1').getAttribute('aria-describedby')).toBe(
      container.id,
    );
    expect(screen.getByLabelText('Parameter value 1').getAttribute('aria-describedby')).toBe(
      container.id,
    );

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '' } });
    const nameField = screen.getByLabelText('Name');
    expect(nameField.getAttribute('aria-invalid')).toBe('true');
    const errorId = nameField.getAttribute('aria-describedby') as string;
    expect(document.getElementById(errorId)?.textContent).toBe('Name is required.');
  });
});

describe('Params and Headers rows', () => {
  const withConfig = (config: SavedRequest['config']) => open({ ...saved, config });
  const row = (key: string, value: string, extra = {}) => ({ key, value, enabled: true, ...extra });

  it('shows column titles and duplicates a row right after itself', async () => {
    withConfig({
      queryParams: [row('page', '1'), row('limit', '10')],
      headers: [],
      body: { type: 'none' },
    });
    await screen.findByLabelText('Name');
    for (const title of ['Use', 'Name', 'Value']) {
      expect(screen.getAllByText(title, { selector: 'span' }).length).toBeGreaterThan(0);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate parameter 1' }));
    expect((screen.getByLabelText('Parameter name 1') as HTMLInputElement).value).toBe('page');
    expect((screen.getByLabelText('Parameter name 2') as HTMLInputElement).value).toBe('page');
    expect((screen.getByLabelText('Parameter value 2') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('Parameter name 3') as HTMLInputElement).value).toBe('limit');
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();
  });

  it('keeps the enabled state of a duplicated row', async () => {
    withConfig({
      queryParams: [{ key: 'debug', value: 'true', enabled: false }],
      headers: [],
      body: { type: 'none' },
    });
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate parameter 1' }));
    expect((screen.getByLabelText('Enable parameter 2') as HTMLInputElement).checked).toBe(false);
  });

  it('does not duplicate a stored secret', async () => {
    withConfig({
      queryParams: [],
      headers: [row('Authorization', SECRET_MASK, { secretId: 's1' })],
      body: { type: 'none' },
    });
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('tab', { name: /Headers/ }));
    const button = screen.getByRole('button', { name: 'Duplicate header 1' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toMatch(/stored secret cannot be duplicated/);
  });
});

describe('More actions menu', () => {
  it('holds Duplicate and Delete, and asks before deleting', async () => {
    open();
    await screen.findByLabelText('Name');
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    const menu = screen.getByRole('menu', { name: 'More actions' });
    expect(within(menu).getByRole('menuitem', { name: 'Duplicate' })).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));

    const confirm = screen.getByRole('group', { name: 'Confirm deleting this request' });
    expect(within(confirm).getByRole('button', { name: 'Confirm delete' })).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'More actions' })).toBeTruthy();
  });
});

describe('environment side card', () => {
  const environment = {
    id: 'e1',
    name: 'Development',
    variables: [
      { id: 'v1', key: 'baseUrl', value: 'https://api.dev.example.test', isSecret: false },
      { id: 'v2', key: 'token', value: SECRET_MASK, isSecret: true },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  function openWithEnvironment(choose: boolean) {
    if (choose) window.localStorage.setItem('devapi.activeEnvironment.w1', 'e1');
    else window.localStorage.removeItem('devapi.activeEnvironment.w1');
    const request: SavedRequest = {
      ...saved,
      urlTemplate: '{{baseUrl}}/users',
      config: {
        queryParams: [],
        headers: [
          { key: 'Authorization', value: 'Bearer {{token}}', enabled: true },
          { key: 'X-Other', value: '{{missing}}', enabled: true },
        ],
        body: { type: 'none' },
      },
    };
    mockApi({
      'GET /api/v1/auth/me': { body: { data: SESSION } },
      [`GET ${WS}/collections`]: { body: { data: tree } },
      [`GET ${WS}/requests/r1`]: { body: { data: request } },
      [`GET ${WS}/environments`]: {
        body: { data: [{ id: 'e1', name: 'Development', variableCount: 2, updatedAt: '' }] },
      },
      [`GET ${WS}/environments/e1`]: { body: { data: environment } },
    });
    renderApp('/requests/r1');
  }

  afterEach(() => window.localStorage.removeItem('devapi.activeEnvironment.w1'));

  it('shows which variables the request uses are defined, secret or missing', async () => {
    openWithEnvironment(true);
    const card = await screen.findByRole('complementary', { name: 'Request variables' });
    expect(await within(card).findByText('2 of 3 defined')).toBeTruthy();
    // The environment's name and the Manage link are on the request bar, not repeated here.
    expect(within(card).queryByText('Development')).toBeNull();
    expect(within(card).queryByRole('link')).toBeNull();
    // No Base URL row: variable values are not shown on the card at all.
    expect(within(card).queryByText('Base URL')).toBeNull();
    expect(card.textContent).not.toContain('api.dev.example.test');

    const item = (name: string) =>
      within(card).getByText(`{{${name}}}`).closest('li') as HTMLElement;
    expect(within(item('baseUrl')).getByText(/Defined/)).toBeTruthy();
    expect(within(item('token')).getByText(/Defined/)).toBeTruthy();
    expect(within(item('token')).getByText(/Secret/)).toBeTruthy();
    expect(within(item('missing')).getByText(/Not defined/)).toBeTruthy();
    // A secret's value is never available to show: only a mask exists in the browser.
    expect(card.textContent).not.toMatch(/Bearer/);
    // The selector and Manage stay next to the URL.
    const bar = screen.getByRole('region', { name: 'Request bar' });
    expect(within(bar).getByRole('link', { name: 'Manage' }).getAttribute('href')).toBe(
      '/environments',
    );
  });

  it('lists the variables as unresolved when no environment is chosen', async () => {
    openWithEnvironment(false);
    const card = await screen.findByRole('complementary', { name: 'Request variables' });
    expect(within(card).getAllByText('Unresolved')).toHaveLength(3);
    expect(within(card).queryByText('Base URL')).toBeNull();
  });

  it('shows no variables panel at all when the request uses none', async () => {
    open({ ...saved, urlTemplate: 'https://example.test/users' });
    await screen.findByLabelText('Name');
    expect(screen.queryByRole('complementary', { name: 'Request variables' })).toBeNull();
    expect(screen.queryByText(/No environment selected/)).toBeNull();
  });
});

describe('empty rows', () => {
  const withNone = (config: SavedRequest['config']) => open({ ...saved, config });
  const none = { queryParams: [], headers: [], body: { type: 'none' } } as SavedRequest['config'];

  it('shows one empty row on Params and Headers when there are none, and it is not an unsaved change', async () => {
    withNone(none);
    await screen.findByLabelText('Name');
    expect((screen.getByLabelText('Parameter name 1') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Parameter value 1') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('tab', { name: /Headers/ }));
    expect((screen.getByLabelText('Header name 1') as HTMLInputElement).value).toBe('');
    // Nothing was typed, so nothing is unsaved.
    expect(screen.queryByText(/Unsaved changes/)).toBeNull();
  });

  it('does not count empty or switched-off rows in the tab counts', async () => {
    withNone({
      queryParams: [
        { key: 'page', value: '1', enabled: true },
        { key: 'debug', value: 'true', enabled: false },
        { key: '', value: '', enabled: true },
      ],
      headers: [{ key: '', value: '', enabled: true }],
      body: { type: 'none' },
    });
    await screen.findByLabelText('Name');
    expect(screen.getByRole('tab', { name: 'Params(1)' })).toBeTruthy();
    // A list of only an empty row has no count at all.
    expect(screen.getByRole('tab', { name: 'Headers' })).toBeTruthy();
  });

  it('says what an empty list is for', async () => {
    withNone(none);
    await screen.findByLabelText('Name');
    expect(screen.getByText(/added to the URL as \?name=value/)).toBeTruthy();
  });

  it('typing in the empty row makes it a real row, without losing focus', async () => {
    withNone(none);
    await screen.findByLabelText('Name');
    const name = screen.getByLabelText('Parameter name 1') as HTMLInputElement;
    name.focus();
    fireEvent.change(name, { target: { value: 'page' } });
    const again = screen.getByLabelText('Parameter name 1') as HTMLInputElement;
    // The same input stays in place, so typing carries on uninterrupted.
    expect(again).toBe(name);
    expect(again.value).toBe('page');
    expect(screen.getByText(/Unsaved changes/)).toBeTruthy();
    expect(screen.queryByLabelText('Parameter name 2')).toBeNull();
  });

  it('"Add" goes to the empty row instead of adding a second blank one, then adds when there are rows', async () => {
    withNone(none);
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
    expect(document.activeElement).toBe(screen.getByLabelText('Parameter name 1'));
    expect(screen.queryByLabelText('Parameter name 2')).toBeNull();

    fireEvent.change(screen.getByLabelText('Parameter name 1'), { target: { value: 'a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add parameter' }));
    expect(screen.getByLabelText('Parameter name 2')).toBeTruthy();
  });

  it('shows an empty row for form fields too', async () => {
    withNone(none);
    await screen.findByLabelText('Name');
    fireEvent.click(screen.getByRole('tab', { name: /Body/ }));
    fireEvent.click(screen.getByLabelText('Form (URL-encoded)'));
    expect((screen.getByLabelText('Field name 1') as HTMLInputElement).value).toBe('');
  });
});
