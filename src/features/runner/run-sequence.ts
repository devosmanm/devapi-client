import { ApiError } from '../../lib/api-client';
import type { AssertionDto, TestRun } from '../assertions/types';
import type { CollectionNode, HttpMethod } from '../collections';
import { EXTRACTION_PROBLEM } from '../execution/extraction-text';
import type { ExecutionResult, ExtractionStatus } from '../execution/types';

// Runs saved requests one after another. It holds no state of its own and talks to the server
// only through `RunnerApi`, which uses the same endpoints as Send and "Run tests", so every
// protection there (destination rules, limits, secrets, history, saved values) applies unchanged.

export type RunItem = {
  id: string;
  name: string;
  method: HttpMethod;
  /** The folders it sits in below the place being run, such as "Users / Admin". */
  path: string;
};

type Container = Pick<CollectionNode, 'folders' | 'requests'>;

/** Everything in a collection or folder, in the order the sidebar shows it. */
export function runItems(container: Container, path = ''): RunItem[] {
  return [
    ...container.folders.flatMap((folder) =>
      runItems(folder, path ? `${path} / ${folder.name}` : folder.name),
    ),
    ...container.requests.map(({ id, name, method }) => ({ id, name, method, path })),
  ];
}

export type StepStatus = 'waiting' | 'running' | 'passed' | 'failed' | 'not_run';

export type Step = {
  status: StepStatus;
  statusCode?: number;
  durationMs?: number;
  /** Present when the request has switched-on tests. */
  tests?: { passed: number; total: number };
  /** Plain reasons it failed; empty when it passed. */
  problems: string[];
  /** Variables this step saved into the environment. */
  saved: string[];
};

export const emptyStep = (status: StepStatus): Step => ({ status, problems: [], saved: [] });

export type RunEnd =
  | { reason: 'finished' }
  | { reason: 'stopped' }
  | { reason: 'first_failure' }
  /** Nothing further could be sent. */
  | { reason: 'error'; message: string };

export type RunnerApi = {
  listAssertions: (requestId: string) => Promise<AssertionDto[]>;
  test: (requestId: string, signal: AbortSignal) => Promise<TestRun>;
  send: (requestId: string, signal: AbortSignal) => Promise<ExecutionResult>;
};

// When the server says too many requests were sent, wait and try the same one again. The limit is
// counted per minute, so these waits together comfortably outlast it.
export const RATE_WAIT_MS = 10_000;
export const RATE_ATTEMPTS = 10;

/** Resolves after `ms`, or rejects as soon as the run is stopped. */
export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stopped = () => {
      clearTimeout(timer);
      reject(new DOMException('Stopped', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stopped);
      resolve();
    }, ms);
    if (signal.aborted) stopped();
    else signal.addEventListener('abort', stopped, { once: true });
  });
}

/**
 * Whether a request passed. With tests, every switched-on test must pass. Without tests, any
 * answer below 400 passes. Either way, a value the request should have saved must be saved,
 * because later requests usually depend on it.
 */
export function judge(execution: ExecutionResult, test?: TestRun): Step {
  const problems: string[] = [];
  const response = execution.response;

  if (execution.outcome === 'transport_error' || !response) {
    problems.push(execution.transportError?.message ?? 'No response was received.');
  } else if (test) {
    for (const result of test.results) {
      if (result.status === 'failed' || result.status === 'error') problems.push(result.message);
    }
  } else if (response.statusCode >= 400) {
    problems.push(`The status was ${response.statusCode}. Without tests, 400 and above fails.`);
  }

  const saved: string[] = [];
  for (const item of execution.extractions ?? []) {
    if (item.status === 'saved') saved.push(item.variable);
    else {
      const reason = EXTRACTION_PROBLEM[item.status as Exclude<ExtractionStatus, 'saved'>];
      problems.push(`{{${item.variable}}} ${reason}`);
    }
  }

  return {
    status: problems.length > 0 ? 'failed' : 'passed',
    ...(response ? { statusCode: response.statusCode } : {}),
    durationMs: execution.durationMs,
    ...(test
      ? {
          tests: { passed: test.summary.passed, total: test.results.length - test.summary.skipped },
        }
      : {}),
    problems,
    saved,
  };
}

async function runOne(api: RunnerApi, requestId: string, signal: AbortSignal): Promise<Step> {
  const assertions = await api.listAssertions(requestId);
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
  if (assertions.some((assertion) => assertion.enabled)) {
    const test = await api.test(requestId, signal);
    return judge(test.execution, test);
  }
  return judge(await api.send(requestId, signal));
}

const isRateLimit = (error: unknown) => error instanceof ApiError && error.code === 'RATE_LIMITED';

/** A failure after which sending more requests is pointless. */
const endsRun = (error: unknown) =>
  !(error instanceof ApiError) ||
  error.status === 401 ||
  error.code === 'EXECUTION_DISABLED' ||
  error.code === 'EMAIL_NOT_VERIFIED' ||
  // The free trial is over or used up: every remaining request would fail the same way.
  error.code === 'TRIAL_ENDED' ||
  error.code === 'TRIAL_LIMIT' ||
  error.code === 'TRIAL_FULL' ||
  isRateLimit(error);

function failureStep(error: unknown): Step {
  const problems =
    error instanceof ApiError
      ? [error.message, ...(error.details ?? []).map((detail) => detail.message)]
      : ['Could not reach the server.'];
  return { status: 'failed', problems, saved: [] };
}

export async function runSequence(args: {
  items: readonly RunItem[];
  api: RunnerApi;
  signal: AbortSignal;
  stopOnFailure: boolean;
  onStep: (requestId: string, step: Step) => void;
  onWaiting: (waiting: boolean) => void;
  pause?: (ms: number, signal: AbortSignal) => Promise<void>;
}): Promise<RunEnd> {
  const { items, api, signal, onStep, onWaiting, pause = wait } = args;

  for (const item of items) {
    if (signal.aborted) return { reason: 'stopped' };
    onStep(item.id, emptyStep('running'));

    let step: Step;
    let fatal: string | null = null;
    try {
      for (let attempt = 1; ; attempt += 1) {
        try {
          step = await runOne(api, item.id, signal);
          break;
        } catch (error) {
          if (!isRateLimit(error) || attempt >= RATE_ATTEMPTS || signal.aborted) throw error;
          onWaiting(true);
          await pause(RATE_WAIT_MS, signal);
          onWaiting(false);
        }
      }
    } catch (error) {
      onWaiting(false);
      if (signal.aborted) {
        onStep(item.id, emptyStep('not_run'));
        return { reason: 'stopped' };
      }
      step = failureStep(error);
      if (endsRun(error)) fatal = step.problems[0] as string;
    }

    onStep(item.id, step);
    if (fatal !== null) return { reason: 'error', message: fatal };
    if (step.status === 'failed' && args.stopOnFailure) return { reason: 'first_failure' };
  }
  return { reason: 'finished' };
}
