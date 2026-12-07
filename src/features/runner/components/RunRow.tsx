import { Link } from 'react-router-dom';
import { MethodBadge } from '../../../components/MethodBadge';
import { formatDuration } from '../../../lib/format';
import type { RunItem, Step, StepStatus } from '../run-sequence';

// Words and a mark, so the colour is never the only signal.
const STATUS: Record<StepStatus, { label: string; mark: string; className: string }> = {
  waiting: { label: 'Waiting', mark: '…', className: 'text-fg-muted' },
  running: { label: 'Running', mark: '›', className: 'text-brand-700' },
  passed: { label: 'Passed', mark: '✓', className: 'text-success' },
  failed: { label: 'Failed', mark: '✕', className: 'text-danger' },
  not_run: { label: 'Not run', mark: '–', className: 'text-fg-muted' },
};

type Props = {
  item: RunItem;
  step: Step | undefined;
  included: boolean;
  /** True while a run is going: the list cannot be changed and links would stop the run. */
  locked: boolean;
  first: boolean;
  last: boolean;
  onInclude: (included: boolean) => void;
  onMove: (direction: -1 | 1) => void;
};

export function RunRow({ item, step, included, locked, first, last, onInclude, onMove }: Props) {
  const status = step ? STATUS[step.status] : null;
  const facts = step
    ? [
        step.statusCode !== undefined ? `Status ${step.statusCode}` : null,
        step.durationMs !== undefined ? formatDuration(step.durationMs) : null,
        step.tests ? `${step.tests.passed} of ${step.tests.total} tests passed` : null,
        step.saved.length > 0
          ? `Saved ${step.saved.map((name) => `{{${name}}}`).join(', ')}`
          : null,
      ].filter(Boolean)
    : [];

  return (
    <li aria-label={item.name} className="p-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="checkbox"
          aria-label={`Include ${item.name}`}
          checked={included}
          disabled={locked}
          onChange={(event) => onInclude(event.target.checked)}
        />
        <MethodBadge method={item.method} />
        <div className="min-w-0 flex-1">
          {locked ? (
            <span className="block truncate font-medium">{item.name}</span>
          ) : (
            <Link
              to={`/requests/${item.id}`}
              className="block truncate font-medium hover:underline"
            >
              {item.name}
            </Link>
          )}
          {item.path && <span className="block truncate text-xs text-fg-muted">{item.path}</span>}
        </div>
        {status && (
          <span className={`shrink-0 font-medium ${status.className}`}>
            <span aria-hidden>{status.mark} </span>
            {status.label}
          </span>
        )}
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            aria-label={`Move ${item.name} up`}
            disabled={locked || first}
            onClick={() => onMove(-1)}
            className="btn btn-ghost btn-sm"
          >
            ↑
          </button>
          <button
            type="button"
            aria-label={`Move ${item.name} down`}
            disabled={locked || last}
            onClick={() => onMove(1)}
            className="btn btn-ghost btn-sm"
          >
            ↓
          </button>
        </div>
      </div>
      {facts.length > 0 && (
        <p className="mt-1 pl-7 text-xs text-fg-secondary">{facts.join(' · ')}</p>
      )}
      {step && step.problems.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-11 text-xs text-danger">
          {step.problems.map((problem, index) => (
            <li key={`${index}:${problem}`} className="break-words">
              {problem}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
