import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, SESSION } from '../test/render-app';
import { THEME_STORAGE_KEY } from '../lib/theme';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete document.documentElement.dataset['theme'];
});
beforeEach(() => {
  window.localStorage.clear();
  mockApi({ 'GET /api/v1/auth/me': { body: { data: SESSION } } });
});

const theme = () => document.documentElement.dataset['theme'];

describe('light and dark theme', () => {
  it('switches from the header, says what the next click does, and remembers the choice', async () => {
    renderApp('/dashboard');
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to dark theme' }));
    expect(theme()).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(theme()).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('offers Light, Dark and the device setting in Settings, with the current one selected', async () => {
    renderApp('/settings');
    const group = within(await screen.findByRole('group', { name: 'Theme' }));
    expect((group.getByLabelText('Same as my device') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(group.getByLabelText('Dark'));
    expect(theme()).toBe('dark');
    expect((group.getByLabelText('Dark') as HTMLInputElement).checked).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    // The header button follows the same choice.
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeTruthy();
  });
});
