import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION, type MockRoutes } from '../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const signedOut: MockRoutes = {
  'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
};
const session = (emailVerified: boolean, verificationRequired = false): MockRoutes => ({
  'GET /api/v1/auth/me': {
    body: {
      data: {
        ...SESSION,
        user: { ...SESSION.user, emailVerified },
        email: { enabled: true, verificationRequired },
      },
    },
  },
});
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const posts = (calls: { method: string; path: string; body: unknown }[]) =>
  calls.filter((call) => call.method === 'POST');
const TOKEN = 'abcdefghijklmnopqrstuvwxyz0123456789';

describe('asking for a reset link', () => {
  it('is reached from the sign-in page, and says the same whatever the address', async () => {
    const { calls } = mockApi({
      ...signedOut,
      // What the server really answers.
      'POST /api/v1/auth/password-reset/request': { status: 202, body: { data: null } },
    });
    renderApp('/login');
    fireEvent.click(await screen.findByRole('link', { name: 'Forgot your password?' }));
    await screen.findByRole('heading', { name: 'Reset your password' });
    type('Email', '  me@example.test ');
    press('Send a reset link');
    expect((await screen.findByRole('status')).textContent).toMatch(/If there is an account/);
    expect(posts(calls)[0]?.body).toEqual({ email: 'me@example.test' });
  });

  it('says when this server cannot send mail', async () => {
    mockApi({
      ...signedOut,
      'POST /api/v1/auth/password-reset/request': apiError(
        503,
        'EMAIL_UNAVAILABLE',
        'This server cannot send email. Ask whoever runs it for help.',
      ),
    });
    renderApp('/forgot-password');
    type('Email', 'me@example.test');
    press('Send a reset link');
    expect((await screen.findByRole('alert')).textContent).toMatch(/cannot send email/);
  });
});

describe('choosing a new password from the link', () => {
  it('sends the token from the address with the new password', async () => {
    const { calls } = mockApi({
      ...signedOut,
      'POST /api/v1/auth/password-reset/confirm': { status: 204 },
    });
    renderApp(`/reset-password#token=${TOKEN}`);
    await screen.findByRole('heading', { name: 'Choose a new password' });

    type('New password', 'short');
    press('Change password');
    expect(screen.getByRole('alert').textContent).toMatch(/at least 12/);
    type('New password', 'a-long-new-password');
    type('New password again', 'a-different-password');
    press('Change password');
    expect(screen.getByRole('alert').textContent).toMatch(/not the same/);
    expect(posts(calls)).toEqual([]);

    type('New password again', 'a-long-new-password');
    press('Change password');
    expect((await screen.findByRole('status')).textContent).toMatch(/every device was signed out/);
    expect(posts(calls)[0]?.body).toEqual({ token: TOKEN, password: 'a-long-new-password' });
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
  });

  it('explains a spent or expired link and offers a new one', async () => {
    mockApi({
      ...signedOut,
      'POST /api/v1/auth/password-reset/confirm': apiError(
        400,
        'VALIDATION_ERROR',
        'This link is not valid or has expired. Ask for a new one.',
      ),
    });
    renderApp(`/reset-password#token=${TOKEN}`);
    type('New password', 'a-long-new-password');
    type('New password again', 'a-long-new-password');
    press('Change password');
    expect((await screen.findByRole('alert')).textContent).toMatch(/not valid or has expired/);
    expect(screen.getByRole('link', { name: 'Ask for a new link' })).toBeTruthy();
  });

  it('asks for the emailed link when there is no token', async () => {
    mockApi(signedOut);
    renderApp('/reset-password');
    expect((await screen.findByRole('alert')).textContent).toMatch(/needs the link/);
    expect(screen.queryByLabelText('New password')).toBeNull();
  });
});

describe('confirming an email address', () => {
  it('confirms only when the button is pressed', async () => {
    const { calls } = mockApi({
      ...signedOut,
      'POST /api/v1/auth/email-confirmation/confirm': { status: 204 },
    });
    renderApp(`/verify-email#token=${TOKEN}`);
    await screen.findByRole('button', { name: 'Confirm my email address' });
    expect(posts(calls)).toEqual([]);
    press('Confirm my email address');
    expect((await screen.findByRole('status')).textContent).toMatch(/is confirmed/);
    expect(posts(calls)[0]?.body).toEqual({ token: TOKEN });
  });

  it('reminds an unconfirmed account, and can send the link again', async () => {
    // Where confirming is not required, the app is usable and a bar reminds.
    const { calls } = mockApi({
      ...session(false),
      'POST /api/v1/auth/email-confirmation/request': { status: 202, body: { data: null } },
    });
    renderApp('/dashboard');
    const banner = await screen.findByRole('region', { name: 'Email confirmation' });
    expect(banner.textContent).toMatch(/dev@example\.test\./);
    fireEvent.click(within(banner).getByRole('button', { name: 'Send the link again' }));
    expect((await within(banner).findByRole('status')).textContent).toMatch(/Check your inbox/);
    expect(posts(calls)).toHaveLength(1);
  });

  it('shows no reminder once confirmed, or when the server sends no mail', async () => {
    mockApi(session(true));
    renderApp('/settings');
    expect(await screen.findByText(/Email address confirmed/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Email confirmation' })).toBeNull();
    cleanup();

    mockApi({ 'GET /api/v1/auth/me': { body: { data: SESSION } } });
    renderApp('/settings');
    await screen.findByRole('heading', { name: 'Settings' });
    expect(screen.queryByRole('region', { name: 'Email confirmation' })).toBeNull();
    expect(screen.queryByText(/not confirmed yet/)).toBeNull();
  });
});

describe('deleting the account', () => {
  const open = async (reply: MockRoutes) => {
    const mocks = mockApi({ 'GET /api/v1/auth/me': { body: { data: SESSION } }, ...reply });
    renderApp('/settings');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account…' }));
    return mocks;
  };
  const submit = () =>
    screen.getByRole('button', { name: 'Delete account permanently' }) as HTMLButtonElement;

  it('needs the password and the word, typed exactly', async () => {
    const { calls } = await open({});
    expect(submit().disabled).toBe(true);
    type('Your password', 'my-password-123');
    type(/Type DELETE/, 'delete');
    expect(submit().disabled).toBe(true);
    type(/Type DELETE/, 'DELETE');
    expect(submit().disabled).toBe(false);
    press('Cancel');
    expect(posts(calls)).toEqual([]);
  });

  it('deletes, forgets what this browser remembered, and says goodbye', async () => {
    window.localStorage.setItem('devapi.activeEnvironment.w1', 'e1');
    const { calls } = await open({ 'POST /api/v1/auth/account/delete': { status: 204 } });
    type('Your password', 'my-password-123');
    type(/Type DELETE/, 'DELETE');
    fireEvent.click(submit());
    expect(await screen.findByRole('heading', { name: 'Account deleted' })).toBeTruthy();
    await waitFor(() =>
      expect(window.localStorage.getItem('devapi.activeEnvironment.w1')).toBeNull(),
    );
    expect(posts(calls)[0]?.body).toEqual({ password: 'my-password-123', confirmation: 'DELETE' });
  });

  it('shows a wrong password and stays', async () => {
    await open({
      'POST /api/v1/auth/account/delete': apiError(400, 'VALIDATION_ERROR', 'Not correct.', [
        { field: 'password', message: 'The password is not correct.' },
      ]),
    });
    type('Your password', 'wrong-password-1');
    type(/Type DELETE/, 'DELETE');
    fireEvent.click(submit());
    expect((await screen.findByRole('alert')).textContent).toBe('The password is not correct.');
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  });
});

describe('when the address must be confirmed first', () => {
  const waiting = () => screen.findByRole('heading', { name: 'Check your email' });

  it.each(['/dashboard', '/settings', '/history', '/environments'])(
    'shows "Check your email" instead of %s',
    async (path) => {
      const { calls } = mockApi(session(false, true));
      renderApp(path);
      await waiting();
      expect(screen.getByText('dev@example.test')).toBeTruthy();
      expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
      // None of the workspace was even asked for.
      expect(calls.filter((call) => call.path.includes('/workspaces/'))).toEqual([]);
    },
  );

  it('can send the link again, and can sign out', async () => {
    let signedIn = true;
    const { calls } = mockApi({
      'GET /api/v1/auth/me': () =>
        signedIn
          ? (session(false, true)['GET /api/v1/auth/me'] as { body: unknown })
          : apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
      'POST /api/v1/auth/email-confirmation/request': { status: 202, body: { data: null } },
      'POST /api/v1/auth/logout': () => {
        signedIn = false;
        return { status: 204 };
      },
    });
    renderApp('/check-email');
    await waiting();
    press('Send the link again');
    expect((await screen.findByRole('status')).textContent).toMatch(/Check your inbox/);
    press('Sign out');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(posts(calls)).toHaveLength(2);
  });

  it('opens the dashboard once the address is confirmed', async () => {
    let confirmed = false;
    mockApi({
      'GET /api/v1/auth/me': () =>
        session(confirmed, true)['GET /api/v1/auth/me'] as { body: unknown },
    });
    renderApp('/dashboard');
    await waiting();
    // Confirmed meanwhile, for example on a phone.
    confirmed = true;
    press('I have confirmed it');
    expect(
      await screen.findByRole('heading', { name: 'Personal workspace', level: 1 }),
    ).toBeTruthy();
  });

  it('goes straight to the dashboard after confirming in the signed-in browser', async () => {
    let confirmed = false;
    mockApi({
      'GET /api/v1/auth/me': () =>
        session(confirmed, true)['GET /api/v1/auth/me'] as { body: unknown },
      'POST /api/v1/auth/email-confirmation/confirm': () => {
        confirmed = true;
        return { status: 204 };
      },
    });
    renderApp(`/verify-email#token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm my email address' }));
    expect(
      await screen.findByRole('heading', { name: 'Personal workspace', level: 1 }),
    ).toBeTruthy();
  });
});
