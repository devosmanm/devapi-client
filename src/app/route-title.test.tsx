import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { mockApi, renderApp } from '../test/render-app';

afterEach(cleanup);

const SITE_DEFAULT = 'DevAPI Studio – Build, send and test HTTP API requests';

describe('page titles', () => {
  it('gives the public pages their own tab titles', async () => {
    mockApi({
      'GET /api/v1/auth/me': {
        status: 401,
        body: { error: { code: 'UNAUTHENTICATED', message: 'No', requestId: 'r1' } },
      },
    });

    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(document.title).toBe(SITE_DEFAULT);
    cleanup();

    renderApp('/login');
    await screen.findByRole('button', { name: /sign in/i });
    expect(document.title).toBe('Sign in – DevAPI Studio');
    cleanup();

    renderApp('/no-such-page');
    await screen.findByRole('heading', { level: 1 });
    expect(document.title).toBe('Page not found – DevAPI Studio');
  });
});
