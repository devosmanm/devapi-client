import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, SESSION } from '../../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const WS = '/api/v1/workspaces/w1';

async function openDialog() {
  const mocks = mockApi({
    'GET /api/v1/auth/me': { body: { data: SESSION } },
    [`GET ${WS}/collections`]: { body: { data: [] } },
  });
  renderApp('/dashboard');
  fireEvent.click(await screen.findByRole('button', { name: 'New' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Import from cURL…' }));
  const dialog = await screen.findByRole('dialog', { name: 'Import from cURL' });
  return { ...mocks, dialog: within(dialog) };
}

const paste = (dialog: ReturnType<typeof within>, text: string) =>
  fireEvent.change(dialog.getByLabelText('cURL command'), { target: { value: text } });

describe('Import from cURL', () => {
  it('is offered in the New menu, with a note that nothing is sent', async () => {
    const { dialog } = await openDialog();
    expect(dialog.getByLabelText('cURL command')).toBeTruthy();
    expect(dialog.getByText(/Nothing is sent until you press Send/)).toBeTruthy();
  });

  it('opens the command as a new, unsaved request, and sends and saves nothing', async () => {
    const { dialog, calls } = await openDialog();
    paste(
      dialog,
      `curl -X POST 'https://api.example.test/users?active=true' -H 'Content-Type: application/json' -H 'Authorization: Bearer tok123' -d '{"name":"Ada"}'`,
    );
    fireEvent.click(dialog.getByRole('button', { name: 'Import' }));

    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('POST /users');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((screen.getByLabelText('URL') as HTMLInputElement).value).toBe(
      'https://api.example.test/users',
    );
    expect((screen.getByLabelText('Method') as HTMLSelectElement).value).toBe('POST');
    expect(screen.getByText('Not saved yet')).toBeTruthy();
    // The query string became a parameter, the Bearer header became the Auth setting.
    expect(screen.getByRole('tab', { name: /^Params\s*\(1\)/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Auth\s*\(1\)/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Body\s*\(1\)/ })).toBeTruthy();
    // Importing only reads text: no request was sent and nothing was saved.
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
  });

  it('shows what is wrong and keeps the text, without closing', async () => {
    const { dialog } = await openDialog();
    paste(dialog, 'wget https://x.test');
    fireEvent.click(dialog.getByRole('button', { name: 'Import' }));
    expect(dialog.getByRole('alert').textContent).toMatch(/must start with "curl"/);
    expect((dialog.getByLabelText('cURL command') as HTMLTextAreaElement).value).toBe(
      'wget https://x.test',
    );
    // Typing again clears the message.
    paste(dialog, 'curl https://x.test');
    expect(dialog.queryByRole('alert')).toBeNull();
  });

  it('lists what could not be carried over before opening the request', async () => {
    const { dialog } = await openDialog();
    paste(dialog, 'curl -k -F a=b https://x.test/upload');
    fireEvent.click(dialog.getByRole('button', { name: 'Import' }));

    const notes = await dialog.findByRole('list', { name: 'Notes about the import' });
    expect(within(notes).getAllByRole('listitem')).toHaveLength(2);
    expect(notes.textContent).toMatch(/insecure/);
    expect(notes.textContent).toMatch(/multipart/i);
    // Still in the dialog until the user opens it.
    expect(screen.queryByLabelText('Name')).toBeNull();

    fireEvent.click(dialog.getByRole('button', { name: 'Open request' }));
    expect(((await screen.findByLabelText('Name')) as HTMLInputElement).value).toBe('GET /upload');
  });

  it('can go back from the notes to the text', async () => {
    const { dialog } = await openDialog();
    paste(dialog, 'curl -k https://x.test/a');
    fireEvent.click(dialog.getByRole('button', { name: 'Import' }));
    fireEvent.click(await dialog.findByRole('button', { name: 'Back' }));
    expect((dialog.getByLabelText('cURL command') as HTMLTextAreaElement).value).toBe(
      'curl -k https://x.test/a',
    );
  });

  it('closes with Cancel and with Escape', async () => {
    const first = await openDialog();
    fireEvent.click(first.dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Import from cURL…' }));
    await screen.findByRole('dialog', { name: 'Import from cURL' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
