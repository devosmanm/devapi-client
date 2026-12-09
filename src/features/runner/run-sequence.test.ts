import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api-client';
import type { AssertionDto, TestRun } from '../assertions/types';
import type { ExecutionResult } from '../execution/types';
import {
  judge,
  RATE_ATTEMPTS,
  runItems,
  runSequence,
  wait,
  type RunItem,
  type RunnerApi,
  type Step,
} from './run-sequence';

const item = (id: string): RunItem => ({ id, name: id, method: 'GET', path: '' });

const response = (statusCode: number, extra: Partial<ExecutionResult> = {}): ExecutionResult => ({
  outcome: 'response',
  durationMs: 12,
  redirects: [],
  response: {
    statusCode,
    statusText: '',
    headers: [],
    contentType: null,
    bodyText: '',
    bodyIsBinary: false,
    bodyTruncated: false,
    sizeBytes: 0,
    finalUrl: 'https://x.test/',
  },
  ...extra,
});

const assertion = (enabled: boolean): AssertionDto => ({
  id: 'a1',
  type: 'status',
  operator: 'equals',
  expected: 200,
  enabled,
});

const testRun = (status: 'passed' | 'failed', execution = response(200)): TestRun => ({
  execution,
  results: [
    { assertionId: 'a1', status, message: status === 'passed' ? 'ok' : 'Expected status 201.' },
    { assertionId: 'a2', status: 'skipped', message: 'Switched off.' },
  ],
  summary: {
    total: 2,
    passed: status === 'passed' ? 1 : 0,
    failed: status === 'failed' ? 1 : 0,
    errors: 0,
    skipped: 1,
  },
});

const fakeApi = (extra: Partial<RunnerApi> = {}): RunnerApi => ({
  listAssertions: vi.fn(() => Promise.resolve([])),
  test: vi.fn(() => Promise.resolve(testRun('passed'))),
  send: vi.fn(() => Promise.resolve(response(200))),
  ...extra,
});

async function run(
  api: RunnerApi,
  options: {
    ids?: string[];
    stopOnFailure?: boolean;
    controller?: AbortController;
    pause?: (ms: number, signal: AbortSignal) => Promise<void>;
  } = {},
) {
  const steps = new Map<string, Step>();
  const waits: boolean[] = [];
  const end = await runSequence({
    items: (options.ids ?? ['a', 'b', 'c']).map(item),
    api,
    signal: (options.controller ?? new AbortController()).signal,
    stopOnFailure: options.stopOnFailure ?? false,
    onStep: (id, step) => steps.set(id, step),
    onWaiting: (value) => waits.push(value),
    pause: options.pause ?? (() => Promise.resolve()),
  });
  return { end, steps, waits };
}

describe('what a run covers', () => {
  it('follows the sidebar: folders first, then requests, naming the folder path', () => {
    const request = (id: string) => ({ id, name: id, method: 'GET' as const, sortOrder: 0 });
    const folder = (name: string, folders: never[] | object[], requests: object[]) => ({
      id: name,
      name,
      sortOrder: 0,
      folders,
      requests,
    });
    const items = runItems({
      folders: [folder('Users', [folder('Admin', [], [request('deep')])], [request('user')])],
      requests: [request('top')],
    } as never);
    expect(items.map((i) => [i.id, i.path])).toEqual([
      ['deep', 'Users / Admin'],
      ['user', 'Users'],
      ['top', ''],
    ]);
  });
});

describe('whether a request passed', () => {
  it.each([
    [200, 'passed'],
    [302, 'passed'],
    [399, 'passed'],
    [400, 'failed'],
    [500, 'failed'],
  ])('without tests, status %i is %s', (status, expected) => {
    expect(judge(response(status)).status).toBe(expected);
  });

  it('with tests, only the tests decide', () => {
    // A 404 that the test expects is a pass.
    expect(judge(response(404), testRun('passed', response(404))).status).toBe('passed');
    const failed = judge(response(200), testRun('failed'));
    expect(failed.status).toBe('failed');
    expect(failed.problems).toEqual(['Expected status 201.']);
    // Switched-off tests are not counted.
    expect(failed.tests).toEqual({ passed: 0, total: 1 });
  });

  it('fails when no response arrived, and says why once', () => {
    const lost: ExecutionResult = {
      outcome: 'transport_error',
      durationMs: 5,
      redirects: [],
      transportError: { code: 'DNS_FAILED', message: 'The host name could not be found.' },
    };
    const step = judge(lost, testRun('failed', lost));
    expect(step.status).toBe('failed');
    expect(step.problems).toEqual(['The host name could not be found.']);
    expect(step.statusCode).toBeUndefined();
  });

  it('fails when a value that should be saved was not', () => {
    const step = judge(
      response(200, {
        extractions: [
          { variable: 'id', secret: false, status: 'saved' },
          { variable: 'token', secret: true, status: 'not_found' },
        ],
      }),
    );
    expect(step.status).toBe('failed');
    expect(step.saved).toEqual(['id']);
    expect(step.problems).toEqual(['{{token}} was not found in this response.']);
  });
});

describe('running in order', () => {
  it('sends one at a time, in order', async () => {
    const log: string[] = [];
    const api = fakeApi({
      send: async (id) => {
        log.push(`start ${id}`);
        await Promise.resolve();
        log.push(`end ${id}`);
        return response(200);
      },
    });
    const { end, steps } = await run(api);
    expect(end).toEqual({ reason: 'finished' });
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
    expect([...steps.values()].map((s) => s.status)).toEqual(['passed', 'passed', 'passed']);
  });

  it('uses "Run tests" for a request with switched-on tests, and a plain send otherwise', async () => {
    const api = fakeApi({
      listAssertions: (id) =>
        Promise.resolve(id === 'a' ? [assertion(true)] : id === 'b' ? [assertion(false)] : []),
    });
    await run(api);
    expect(vi.mocked(api.test).mock.calls.map((call) => call[0])).toEqual(['a']);
    expect(vi.mocked(api.send).mock.calls.map((call) => call[0])).toEqual(['b', 'c']);
  });

  it('carries on after a failure, unless asked to stop', async () => {
    const api = () => fakeApi({ send: (id) => Promise.resolve(response(id === 'a' ? 500 : 200)) });
    const all = await run(api());
    expect(all.end).toEqual({ reason: 'finished' });
    expect(all.steps.size).toBe(3);

    const first = await run(api(), { stopOnFailure: true });
    expect(first.end).toEqual({ reason: 'first_failure' });
    expect([...first.steps.keys()]).toEqual(['a']);
  });

  it('reports a request the server refuses to send, with its reasons, and carries on', async () => {
    const api = fakeApi({
      send: (id) =>
        id === 'a'
          ? Promise.reject(
              new ApiError(422, 'VALIDATION_ERROR', 'The request cannot be sent.', 'r', [
                { field: 'urlTemplate', message: 'These variables need an environment: baseUrl.' },
              ]),
            )
          : Promise.resolve(response(200)),
    });
    const { end, steps } = await run(api);
    expect(end).toEqual({ reason: 'finished' });
    expect(steps.get('a')?.problems).toEqual([
      'The request cannot be sent.',
      'These variables need an environment: baseUrl.',
    ]);
    expect(steps.get('c')?.status).toBe('passed');
  });

  it.each([
    ['sending is switched off', new ApiError(503, 'EXECUTION_DISABLED', 'Sending is off.')],
    ['the session ended', new ApiError(401, 'UNAUTHENTICATED', 'Sign in again.')],
    ['the address is not confirmed', new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Confirm it.')],
    ['the free trial has ended', new ApiError(403, 'TRIAL_ENDED', 'The trial ended.')],
    ['the free trial is used up', new ApiError(429, 'TRIAL_LIMIT', 'All used.')],
    ['the free trial is full for today', new ApiError(429, 'TRIAL_FULL', 'Try tomorrow.')],
    ['the server cannot be reached', new TypeError('Failed to fetch')],
  ])('ends the whole run when %s', async (_label, error) => {
    const api = fakeApi({ send: vi.fn(() => Promise.reject(error)) });
    const { end, steps } = await run(api);
    expect(end.reason).toBe('error');
    expect(steps.size).toBe(1);
    expect(api.send).toHaveBeenCalledTimes(1);
  });
});

describe('the free trial', () => {
  it('carries on after a request to a site the trial does not allow', async () => {
    const api = fakeApi({
      send: vi.fn((requestId: string) =>
        requestId === 'a'
          ? Promise.reject(new ApiError(403, 'TRIAL_DESTINATION', 'Only the test sites.'))
          : Promise.resolve(response(200)),
      ),
    });
    const { end, steps } = await run(api, { ids: ['a', 'b'] });
    expect(end).toEqual({ reason: 'finished' });
    expect(steps.get('a')).toMatchObject({
      status: 'failed',
      problems: ['Only the test sites.'],
    });
    expect(steps.get('b')?.status).toBe('passed');
  });
});

describe('the sending limit', () => {
  const limited = () => new ApiError(429, 'RATE_LIMITED', 'Too many attempts.');

  it('waits and sends the same request again', async () => {
    let refusals = 2;
    const api = fakeApi({
      send: vi.fn(() =>
        refusals-- > 0 ? Promise.reject(limited()) : Promise.resolve(response(200)),
      ),
    });
    const pause = vi.fn(() => Promise.resolve());
    const { end, steps, waits } = await run(api, { ids: ['a'], pause });
    expect(end).toEqual({ reason: 'finished' });
    expect(steps.get('a')?.status).toBe('passed');
    expect(pause).toHaveBeenCalledTimes(2);
    expect(waits.at(-1)).toBe(false);
  });

  it('gives up after enough tries instead of looping for ever', async () => {
    const api = fakeApi({ send: vi.fn(() => Promise.reject(limited())) });
    const { end } = await run(api);
    expect(end).toEqual({ reason: 'error', message: 'Too many attempts.' });
    expect(api.send).toHaveBeenCalledTimes(RATE_ATTEMPTS);
  });
});

describe('stopping', () => {
  it('stops during a request, marks it not run, and sends nothing more', async () => {
    const controller = new AbortController();
    const api = fakeApi({
      send: vi.fn(() => {
        controller.abort();
        return Promise.reject(new DOMException('Aborted', 'AbortError'));
      }),
    });
    const { end, steps } = await run(api, { controller });
    expect(end).toEqual({ reason: 'stopped' });
    expect(steps.get('a')?.status).toBe('not_run');
    expect(api.send).toHaveBeenCalledTimes(1);
  });

  it('does not send a request if stopped while its tests were being read', async () => {
    const controller = new AbortController();
    const api = fakeApi({
      listAssertions: () => {
        controller.abort();
        return Promise.resolve([]);
      },
    });
    const { end } = await run(api, { controller });
    expect(end).toEqual({ reason: 'stopped' });
    expect(api.send).not.toHaveBeenCalled();
  });

  it('interrupts a wait', async () => {
    const controller = new AbortController();
    const waiting = wait(60_000, controller.signal);
    controller.abort();
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' });
    await expect(wait(60_000, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    await expect(wait(1, new AbortController().signal)).resolves.toBeUndefined();
  });
});
