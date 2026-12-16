import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp } from '../test/render-app';
import { DEMO_NOTICE_KEY } from './DemoNotice';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.removeItem(DEMO_NOTICE_KEY);
});

const SIGNED_OUT = {
  'GET /api/v1/auth/me': {
    status: 401,
    body: { error: { code: 'UNAUTHENTICATED', message: 'No', requestId: 'r1' } },
  },
};

describe('demo notice', () => {
  it('tells a first-time visitor it is a demo and why the limits exist, until OK is pressed', () => {
    mockApi(SIGNED_OUT);
    renderApp('/', { demoNotice: true });

    const notice = screen.getByRole('complementary', { name: 'Demo notice' });
    expect(notice.textContent).toMatch(/This is a demo/);
    expect(notice.textContent).toMatch(/To prevent misuse, sending requests is limited/);

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('complementary', { name: 'Demo notice' })).toBeNull();
    expect(window.localStorage.getItem(DEMO_NOTICE_KEY)).toBe('1');
  });

  it('stays away once it was dismissed, on any page', () => {
    window.localStorage.setItem(DEMO_NOTICE_KEY, '1');
    mockApi(SIGNED_OUT);
    renderApp('/login', { demoNotice: true });
    expect(screen.queryByRole('complementary', { name: 'Demo notice' })).toBeNull();
  });

  it('is shown on the sign-in page too, and does not take focus or block the page', () => {
    mockApi(SIGNED_OUT);
    renderApp('/login', { demoNotice: true });
    expect(screen.getByRole('complementary', { name: 'Demo notice' })).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });

  it('still works when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    mockApi(SIGNED_OUT);
    renderApp('/', { demoNotice: true });

    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('complementary', { name: 'Demo notice' })).toBeNull();
  });
});
