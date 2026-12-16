import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api-client';
import { apiError, mockApi, renderApp } from '../../test/render-app';
import { isServerWaking } from './hooks/useSession';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (ms: number) => act(async () => await vi.advanceTimersByTimeAsync(ms));
const signedOut = apiError(401, 'UNAUTHENTICATED', 'Authentication required.');

describe('waiting for a sleeping server', () => {
  it('shows a loader, then a note, and carries on once the server answers', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mockApi({
      'GET /api/v1/auth/me': () => {
        calls += 1;
        // The host's front door answers 503 while the server is still starting.
        return calls === 1 ? apiError(503, 'UNKNOWN_ERROR', 'Starting') : signedOut;
      },
    });
    renderApp('/login');
    await wait(0);

    const loader = screen.getByRole('status');
    expect(loader.textContent).toMatch(/Loading DevAPI Studio/);
    expect(loader.textContent).not.toMatch(/waking up/);

    await wait(2100);
    expect(loader.textContent).toMatch(/The server is waking up\. Please wait a few seconds/);

    await wait(2100);
    await wait(0);
    expect(calls).toBe(2);
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
  });

  it('does not keep asking when the server has really answered with an error', async () => {
    let calls = 0;
    mockApi({
      'GET /api/v1/auth/me': () => {
        calls += 1;
        return apiError(500, 'INTERNAL_ERROR', 'Something went wrong.');
      },
    });
    renderApp('/dashboard');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not reach the server/);
    expect(calls).toBe(1);
  });

  it('counts only a failed connection or 502, 503 and 504 as a server still waking', () => {
    expect(isServerWaking(new TypeError('Failed to fetch'))).toBe(true);
    for (const status of [502, 503, 504]) {
      expect(isServerWaking(new ApiError(status, 'X', 'x'))).toBe(true);
    }
    for (const status of [400, 401, 403, 429, 500]) {
      expect(isServerWaking(new ApiError(status, 'X', 'x'))).toBe(false);
    }
    expect(isServerWaking(new Error('anything else'))).toBe(false);
  });
});
