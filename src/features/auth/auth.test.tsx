import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fillAndSubmit(email: string, password: string, button: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: button }));
}

describe('authentication screens', () => {
  it('shows the public landing page without requiring sign-in', async () => {
    mockApi({
      'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
    });
    renderApp('/');
    expect(
      await screen.findByRole('heading', { name: /Send requests\.Trust the results\./ }),
    ).toBeTruthy();
  });

  it('sends a signed-out visitor from the dashboard to the login page', async () => {
    mockApi({
      'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
    });
    renderApp('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
  });

  it('signs in and shows the workspace', async () => {
    let signedIn = false;
    const { calls } = mockApi({
      'GET /api/v1/auth/me': () =>
        signedIn
          ? { body: { data: SESSION } }
          : apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
      'POST /api/v1/auth/login': () => {
        signedIn = true;
        return { body: { data: { user: SESSION.user } } };
      },
    });
    renderApp('/login');

    await screen.findByRole('heading', { name: 'Sign in' });
    fillAndSubmit('dev@example.test', 'a-long-password', 'Sign in');

    expect(await screen.findByRole('heading', { name: 'Personal workspace' })).toBeTruthy();
    expect(screen.getByText('dev@example.test')).toBeTruthy();
    expect(calls.find((c) => c.path === '/api/v1/auth/login')?.body).toEqual({
      email: 'dev@example.test',
      password: 'a-long-password',
    });
  });

  it('shows the server message for a wrong password and stays on the form', async () => {
    mockApi({
      'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
      'POST /api/v1/auth/login': apiError(401, 'UNAUTHENTICATED', 'Invalid email or password.'),
    });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });
    fillAndSubmit('dev@example.test', 'wrong-password', 'Sign in');

    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password.');
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
  });

  it('shows field-level errors on registration', async () => {
    mockApi({
      'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
      'POST /api/v1/auth/register': apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'password', message: 'Use at least 12 characters.' },
      ]),
    });
    renderApp('/register');
    await screen.findByRole('heading', { name: 'Create your account' });
    fillAndSubmit('new@example.test', 'short', 'Create account');

    await waitFor(() =>
      expect(screen.getAllByText('Use at least 12 characters.').length).toBeGreaterThan(0),
    );
    expect(screen.getByLabelText('Password').getAttribute('aria-invalid')).toBe('true');
  });

  it('explains rate limiting in plain words', async () => {
    mockApi({
      'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
      'POST /api/v1/auth/login': apiError(429, 'RATE_LIMITED', 'Too many attempts.'),
    });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });
    fillAndSubmit('dev@example.test', 'a-long-password', 'Sign in');
    expect((await screen.findByRole('alert')).textContent).toMatch(/wait a few minutes/);
  });

  it('shows a network error message when the server is unreachable', async () => {
    mockApi({
      'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
    });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });
    // The login endpoint is not mocked, so fetch rejects like a dropped connection.
    fillAndSubmit('dev@example.test', 'a-long-password', 'Sign in');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not reach the server/);
  });

  it('keeps a signed-in user off the login page', async () => {
    mockApi({ 'GET /api/v1/auth/me': { body: { data: SESSION } } });
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'Personal workspace' })).toBeTruthy();
  });

  it('signs out and returns to the login page', async () => {
    const { calls } = mockApi({
      'GET /api/v1/auth/me': { body: { data: SESSION } },
      'POST /api/v1/auth/logout': { status: 204 },
    });
    renderApp('/dashboard');
    await screen.findByRole('heading', { name: 'Personal workspace' });
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/v1/auth/logout')).toBe(true);
  });
});
