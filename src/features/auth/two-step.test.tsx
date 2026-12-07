import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiError,
  mockApi,
  renderApp,
  SESSION,
  type MockRoutes,
  type RecordedCall,
} from '../../test/render-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const CHALLENGE = 'challenge-token-abcdefghijklmnop';
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const posts = (calls: RecordedCall[], path: string) =>
  calls.filter((call) => call.method === 'POST' && call.path === `/api/v1/auth/${path}`);

describe('signing in with a code', () => {
  /** Signed out until the code step succeeds. */
  function open(extra: MockRoutes = {}, codeSent = true) {
    let signedIn = false;
    const mocks = mockApi({
      'GET /api/v1/auth/me': () =>
        signedIn
          ? { body: { data: SESSION } }
          : apiError(401, 'UNAUTHENTICATED', 'Authentication required.'),
      'POST /api/v1/auth/login': {
        body: { data: { twoFactorRequired: true, challenge: CHALLENGE, codeSent } },
      },
      'POST /api/v1/auth/login/code': ({ body }) => {
        if ((body as { code: string }).code !== '123456') {
          return apiError(400, 'VALIDATION_ERROR', 'That code is not right.');
        }
        signedIn = true;
        return { body: { data: { user: SESSION.user } } };
      },
      'POST /api/v1/auth/login/code/resend': { status: 202, body: { data: null } },
      ...extra,
    });
    renderApp('/login');
    return mocks;
  }

  async function passwordStep() {
    await screen.findByLabelText('Password');
    type('Email', 'dev@example.test');
    type('Password', 'my-password-123');
    press('Sign in');
    await screen.findByRole('heading', { name: 'Enter your code' });
  }

  it('asks for the code after the password, and only then signs in', async () => {
    const { calls } = open();
    await passwordStep();
    expect(screen.getByText('dev@example.test')).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();

    type('Code', '000000');
    press('Verify');
    expect((await screen.findByRole('alert')).textContent).toBe('That code is not right.');

    type('Code', ' 123456 ');
    press('Verify');
    expect(
      await screen.findByRole('heading', { name: 'Personal workspace', level: 1 }),
    ).toBeTruthy();
    expect(posts(calls, 'login/code').at(-1)?.body).toEqual({
      challenge: CHALLENGE,
      code: '123456',
    });
  });

  it('can send a new code', async () => {
    const { calls } = open();
    await passwordStep();
    press('Send a new code');
    expect((await screen.findByRole('status')).textContent).toMatch(/new code is on its way/);
    expect(posts(calls, 'login/code/resend')[0]?.body).toEqual({ challenge: CHALLENGE });
  });

  it('says when the email could not be sent, and offers backup codes', async () => {
    open({}, false);
    await passwordStep();
    expect(screen.getByText(/could not send the email. Use one of your backup codes/)).toBeTruthy();
  });

  it('goes back to the sign-in form with the password cleared', async () => {
    open();
    await passwordStep();
    press('Back to sign in');
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('dev@example.test');
  });
});

describe('two-step sign-in in Settings', () => {
  const CODES = ['AAAAA-BBBBB', 'CCCCC-DDDDD'];
  const session = (twoFactorEnabled: boolean, emailVerified = true) => ({
    body: {
      data: {
        ...SESSION,
        user: { ...SESSION.user, emailVerified, twoFactorEnabled },
        email: { enabled: true, verificationRequired: false },
      },
    },
  });

  function open(enabled: boolean, extra: MockRoutes = {}) {
    let on = enabled;
    const mocks = mockApi({
      'GET /api/v1/auth/me': () => session(on),
      'GET /api/v1/auth/two-step': () => ({
        body: { data: { enabled: on, recoveryCodesLeft: on ? 7 : 0 } },
      }),
      'POST /api/v1/auth/two-step/start': { body: { data: { challenge: CHALLENGE } } },
      'POST /api/v1/auth/two-step/enable': () => {
        on = true;
        return { body: { data: { recoveryCodes: CODES } } };
      },
      'POST /api/v1/auth/two-step/disable': () => {
        on = false;
        return { status: 204 };
      },
      'POST /api/v1/auth/two-step/recovery-codes': { body: { data: { recoveryCodes: CODES } } },
      ...extra,
    });
    renderApp('/settings');
    return mocks;
  }
  const section = async () =>
    within((await screen.findByRole('heading', { name: 'Two-step sign-in' })).closest('section')!);

  it('turns on with the password and the emailed code, then shows the backup codes', async () => {
    const { calls } = open(false);
    await section();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    type('Your password', 'my-password-123');
    press('Send me a code');
    await screen.findByLabelText('Code from the email');
    type('Code from the email', '123456');
    press('Switch it on');

    const list = await screen.findByRole('list', { name: 'Backup codes' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(CODES);
    expect(posts(calls, 'two-step/start')[0]?.body).toEqual({ password: 'my-password-123' });
    expect(posts(calls, 'two-step/enable')[0]?.body).toEqual({
      challenge: CHALLENGE,
      code: '123456',
    });
    // Once dismissed they are gone for good.
    press('I have saved them');
    expect(screen.queryByText('AAAAA-BBBBB')).toBeNull();
    expect((await section()).getByText(/Two-step sign-in is on/)).toBeTruthy();
  });

  it('turns off with the password', async () => {
    const { calls } = open(true);
    expect((await section()).getByText(/is on/)).toBeTruthy();
    expect(await screen.findByText(/Backup codes left: 7/)).toBeTruthy();
    press('Turn off');
    type('Your password', 'my-password-123');
    press('Turn off two-step sign-in');
    await waitFor(() => expect(screen.getByText('Two-step sign-in is off.')).toBeTruthy());
    expect(posts(calls, 'two-step/disable')[0]?.body).toEqual({ password: 'my-password-123' });
  });

  it('shows a wrong password and changes nothing', async () => {
    open(true, {
      'POST /api/v1/auth/two-step/disable': apiError(400, 'VALIDATION_ERROR', 'No.', [
        { field: 'password', message: 'The password is not correct.' },
      ]),
    });
    await section();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off' }));
    type('Your password', 'wrong-password-1');
    press('Turn off two-step sign-in');
    expect((await screen.findByRole('alert')).textContent).toBe('The password is not correct.');
  });

  it('needs a confirmed address first', async () => {
    mockApi({
      'GET /api/v1/auth/me': session(false, false),
      'GET /api/v1/auth/two-step': {
        body: { data: { enabled: false, recoveryCodesLeft: 0 } },
      },
    });
    renderApp('/settings');
    const button = (await screen.findByRole('button', { name: 'Turn on' })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText('Confirm your email address first.')).toBeTruthy();
  });

  it('is not offered when the server cannot send email', async () => {
    mockApi({ 'GET /api/v1/auth/me': { body: { data: SESSION } } });
    renderApp('/settings');
    await screen.findByRole('heading', { name: 'Settings' });
    expect(screen.queryByRole('heading', { name: 'Two-step sign-in' })).toBeNull();
  });
});
