import { EXTRACTION_PROBLEM } from '../extraction-text';
import type { Extraction, ExtractionStatus } from '../types';

/**
 * What the request's "Save values" rows did with this response. It names variables and what
 * happened, never a value: a saved token is only ever shown (masked) in the environment.
 */
export function ExtractionNotice({ items }: { items: Extraction[] }) {
  if (items.length === 0) return null;
  const saved = items.filter((item) => item.status === 'saved');
  const problems = items.filter((item) => item.status !== 'saved');
  const name = (item: Extraction) => `{{${item.variable}}}`;

  return (
    <div
      role="status"
      aria-label="Values saved from this response"
      className={`rounded-md border px-3 py-2 text-sm ${
        problems.length > 0 ? 'notice-warning' : 'border-line bg-surface-subtle'
      }`}
    >
      {saved.length > 0 && (
        <p>
          <span aria-hidden className="text-success">
            ✓{' '}
          </span>
          Saved to the environment:{' '}
          {saved.map((item, index) => (
            <span key={item.variable}>
              {index > 0 && ', '}
              <code>{name(item)}</code>
              {item.secret && <span className="text-fg-muted"> (secret)</span>}
            </span>
          ))}
          .
        </p>
      )}
      {problems.map((item) => (
        <p key={item.variable}>
          <code>{name(item)}</code>{' '}
          {EXTRACTION_PROBLEM[item.status as Exclude<ExtractionStatus, 'saved'>]}
        </p>
      ))}
    </div>
  );
}
