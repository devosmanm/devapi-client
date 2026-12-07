import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAssertions, runTest } from '../../assertions';
import { useActiveWorkspaceId } from '../../auth';
import { environmentsKey } from '../../environments';
import { sendSavedRequest } from '../../execution';
import { historyKey } from '../../history';
import { emptyStep, runSequence, type RunEnd, type RunItem, type Step } from '../run-sequence';

export type Run = {
  /** The requests of this run, in the order they are sent. */
  ids: string[];
  steps: Record<string, Step>;
  /** Null while it is still going. */
  end: RunEnd | null;
};

/** One run at a time. Leaving the page stops it, so nothing keeps sending unseen. */
export function useRunner() {
  const workspaceId = useActiveWorkspaceId() as string;
  const queryClient = useQueryClient();
  const controller = useRef<AbortController | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(
    async (
      items: readonly RunItem[],
      options: { environmentId: string | undefined; stopOnFailure: boolean },
    ) => {
      if (controller.current) return;
      const current = new AbortController();
      controller.current = current;
      const { environmentId } = options;
      setRun({
        ids: items.map((item) => item.id),
        steps: Object.fromEntries(items.map((item) => [item.id, emptyStep('waiting')])),
        end: null,
      });

      const end = await runSequence({
        items,
        signal: current.signal,
        stopOnFailure: options.stopOnFailure,
        api: {
          listAssertions: (id) => fetchAssertions(workspaceId, id),
          test: (id, signal) => runTest(workspaceId, id, environmentId, signal),
          send: (id, signal) => sendSavedRequest(workspaceId, id, environmentId, signal),
        },
        onStep: (id, step) =>
          setRun((now) => (now ? { ...now, steps: { ...now.steps, [id]: step } } : now)),
        onWaiting: setWaiting,
      });

      controller.current = null;
      setRun((now) =>
        now
          ? {
              ...now,
              end,
              // Whatever was never reached says so.
              steps: Object.fromEntries(
                Object.entries(now.steps).map(([id, step]) => [
                  id,
                  step.status === 'waiting' || step.status === 'running'
                    ? emptyStep('not_run')
                    : step,
                ]),
              ),
            }
          : now,
      );
      // The run added history and may have saved values into the environment.
      void queryClient.invalidateQueries({ queryKey: historyKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: environmentsKey(workspaceId) });
    },
    [workspaceId, queryClient],
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  return { run, waiting, running: run !== null && run.end === null, start, stop };
}
