import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, mockApi, renderApp, SESSION } from '../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const signedOut = {
  'GET /api/v1/auth/me': apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
};
const signedIn = { 'GET /api/v1/auth/me': { body: { data: SESSION } } };
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const toggle = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }));
const types = (...labels: string[]) => labels.map((label) => field(label).type);

describe('Show password', () => {
  it.each([
    ['sign in', '/login'],
    ['register', '/register'],
  ])('shows and hides what was typed on the %s page', async (_name, path) => {
    mockApi(signedOut);
    renderApp(path);
    await screen.findByLabelText('Password');
    fireEvent.change(field('Password'), { target: { value: 'my-secret-password' } });
    expect(field('Password').type).toBe('password');

    toggle('Show password');
    expect(field('Password').type).toBe('text');
    expect(field('Password').value).toBe('my-secret-password');
    // A visible password is never spell checked.
    expect(field('Password').getAttribute('spellcheck')).toBe('false');

    toggle('Show password');
    expect(field('Password').type).toBe('password');
  });

  it('covers both fields when choosing a new password', async () => {
    mockApi(signedOut);
    renderApp('/reset-password#token=abcdefghijklmnopqrstuvwxyz');
    await screen.findByLabelText('New password');
    expect(types('New password', 'New password again')).toEqual(['password', 'password']);
    toggle('Show passwords');
    expect(types('New password', 'New password again')).toEqual(['text', 'text']);
  });

  it('covers all three fields of the password change in Settings', async () => {
    mockApi(signedIn);
    renderApp('/settings');
    await screen.findByLabelText('Current password');
    const labels = ['Current password', 'New password', 'New password again'];
    expect(types(...labels)).toEqual(['password', 'password', 'password']);
    toggle('Show passwords');
    expect(types(...labels)).toEqual(['text', 'text', 'text']);
  });

  it('is offered when deleting the account, and starts hidden again after Cancel', async () => {
    mockApi(signedIn);
    renderApp('/settings');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete my account…' }));
    toggle('Show password');
    expect(field('Your password').type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account…' }));
    expect(field('Your password').type).toBe('password');
  });
});
