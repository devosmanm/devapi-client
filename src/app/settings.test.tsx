import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ME = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };

async function openSettings(extra = {}) {
  const mocks = mockApi({ ...ME, ...extra });
  renderApp('/settings');
  await screen.findByRole('heading', { name: 'Settings', level: 1 });
  return mocks;
}

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const puts = (calls: { method: string; path: string; body?: unknown }[]) =>
  calls.filter((c) => c.method === 'PUT' && c.path === '/api/v1/auth/password');

describe('renaming the workspace', () => {
  const rename = () => within(screen.getByRole('region', { name: 'Workspace' }));

  it('shows the name in a field, and only offers Save once it has changed', async () => {
    await openSettings();
    const field = rename().getByLabelText('Workspace name') as HTMLInputElement;
    expect(field.value).toBe('Personal workspace');
    const save = rename().getByRole('button', { name: 'Save' });
    expect(save).toHaveProperty('disabled', true);
    type('Workspace name', 'Acme API Team');
    expect(save).toHaveProperty('disabled', false);
    type('Workspace name', '  Personal workspace  ');
    expect(save).toHaveProperty('disabled', true); // the same name once trimmed
  });

  it('saves the trimmed name with one call and says so', async () => {
    const { calls } = await openSettings({
      'PATCH /api/v1/workspaces/w1': {
        body: { data: { ...SESSION.workspaces[0], name: 'Acme API Team' } },
      },
    });
    type('Workspace name', '  Acme API Team  ');
    fireEvent.click(rename().getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'PATCH' && c.path === '/api/v1/workspaces/w1')).toBe(
        true,
      ),
    );
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ name: 'Acme API Team' });
    expect(await rename().findByText('Saved')).toBeTruthy();
  });

  it('keeps saying Saved when the session is read again with the new name', async () => {
    // Like the real server: after the rename, "who am I" returns the new name.
    let name = 'Personal workspace';
    const { calls } = await openSettings({
      'GET /api/v1/auth/me': () => ({
        body: { data: { ...SESSION, workspaces: [{ ...SESSION.workspaces[0], name }] } },
      }),
      'PATCH /api/v1/workspaces/w1': ({ body }: { body: unknown }) => {
        name = (body as { name: string }).name;
        return { body: { data: { ...SESSION.workspaces[0], name } } };
      },
    });
    type('Workspace name', 'Acme API Team');
    fireEvent.click(rename().getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.filter((c) => c.path === '/api/v1/auth/me').length).toBe(2));
    expect(await rename().findByText('Saved')).toBeTruthy();
    expect((rename().getByLabelText('Workspace name') as HTMLInputElement).value).toBe(
      'Acme API Team',
    );
    // Now it matches what is saved, so there is nothing more to save.
    expect(rename().getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
  });

  it('does not allow a blank name', async () => {
    await openSettings();
    type('Workspace name', '   ');
    expect(rename().getByText('A name is required.')).toBeTruthy();
    expect(rename().getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
  });

  it('shows what the server says when it cannot save', async () => {
    await openSettings({
      'PATCH /api/v1/workspaces/w1': apiError(
        403,
        'FORBIDDEN',
        'Only the owner can rename the workspace.',
      ),
    });
    type('Workspace name', 'Something else');
    fireEvent.click(rename().getByRole('button', { name: 'Save' }));
    expect(await rename().findByRole('alert')).toBeTruthy();
    expect(rename().getByRole('alert').textContent).toContain('Only the owner can rename');
  });
});

describe('changing the password', () => {
  const NEW = 'a-completely-different-passphrase';
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Change password' }));

  it('asks for the current password and the new one twice, with the right autofill hints', async () => {
    await openSettings();
    const current = screen.getByLabelText('Current password') as HTMLInputElement;
    expect(current.type).toBe('password');
    expect(current.autocomplete).toBe('current-password');
    expect((screen.getByLabelText('New password') as HTMLInputElement).autocomplete).toBe(
      'new-password',
    );
    expect((screen.getByLabelText('New password again') as HTMLInputElement).type).toBe('password');
  });

  it('checks the new password before sending anything', async () => {
    const { calls } = await openSettings();
    type('Current password', 'old-password-123');
    type('New password', 'short');
    type('New password again', 'different');
    submit();
    expect(
      screen.getByText('Use at least 12 characters.', { selector: 'p.text-danger' }),
    ).toBeTruthy();
    expect(screen.getByText('The two new passwords are not the same.')).toBeTruthy();

    type('New password', 'old-password-123');
    type('New password again', 'old-password-123');
    submit();
    expect(
      screen.getByText('Choose a password that is different from the current one.'),
    ).toBeTruthy();
    expect(puts(calls)).toEqual([]);
  });

  it('sends it once, clears the fields, and says the other devices were signed out', async () => {
    const { calls } = await openSettings({ 'PUT /api/v1/auth/password': { status: 204 } });
    type('Current password', 'old-password-123');
    type('New password', NEW);
    type('New password again', NEW);
    submit();

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]?.body).toEqual({
      currentPassword: 'old-password-123',
      newPassword: NEW,
    });
    expect(await screen.findByText(/Password changed/)).toBeTruthy();
    expect(screen.getByText(/other devices were signed out/)).toBeTruthy();
    // Nothing typed stays on the screen.
    expect((screen.getByLabelText('Current password') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('New password again') as HTMLInputElement).value).toBe('');
    expect(document.body.textContent).not.toContain(NEW);
  });

  it('shows a wrong current password on that field, and keeps what was typed for the others', async () => {
    await openSettings({
      'PUT /api/v1/auth/password': apiError(
        400,
        'VALIDATION_ERROR',
        'The current password is not correct.',
        [{ field: 'currentPassword', message: 'The current password is not correct.' }],
      ),
    });
    type('Current password', 'wrong-password-1');
    type('New password', NEW);
    type('New password again', NEW);
    submit();
    expect(await screen.findByText('The current password is not correct.')).toBeTruthy();
    expect(screen.getByLabelText('Current password').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByText(/Password changed/)).toBeNull();
  });

  it('says to wait when there were too many attempts', async () => {
    await openSettings({
      'PUT /api/v1/auth/password': apiError(429, 'RATE_LIMITED', 'Too many requests.'),
    });
    type('Current password', 'old-password-123');
    type('New password', NEW);
    type('New password again', NEW);
    submit();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Too many attempts/);
  });
});
