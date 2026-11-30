import { useEffect, useMemo, useState } from 'react';
import { TOKEN_CLASS, tokenizeJsonLine } from '../../../../lib/json-tokens';
import type { ExampleView } from '../model/view-types';

// Colouring a very large example would create a huge number of elements, so it stays plain.
const HIGHLIGHT_LIMIT = 50_000;
// Examples longer than this start shortened, with a button to show them in full.
const COLLAPSED_LINES = 14;

/**
 * An example or sample value, shown as text in a box: coloured when it is JSON, with a Copy button
 * and, when it is long, "Show all" / "Show less". Only React text nodes are used, never HTML. It is
 * focusable so it can be scrolled by keyboard. The label says where the value came from.
 */
export function CodeBlock({ example }: { example: ExampleView }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const lines = useMemo(() => example.text.split('\n'), [example.text]);
  const long = lines.length > COLLAPSED_LINES;
  const colour = useMemo(() => looksLikeJson(example.text), [example.text]);

  // The "Copied" message clears itself.
  useEffect(() => {
    if (copied === 'idle') return;
    const timer = setTimeout(() => setCopied('idle'), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(example.text);
      setCopied('done');
    } catch {
      setCopied('failed');
    }
  }

  return (
    <figure className="space-y-1.5">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="flex flex-wrap items-baseline gap-x-2">
          {/* The name of an example from the document ("Two pets"). The generic "Example" and a generated
              example are already described by the heading and the line beside it. */}
          {example.kind === 'provided' && example.label !== 'Example' && (
            <span className="font-medium">{example.label}</span>
          )}
          <span className="text-xs text-fg-muted">
            {example.kind === 'generated'
              ? 'generated, not from the document'
              : 'from the OpenAPI document'}
          </span>
        </span>
        {!example.note && (
          <span className="flex items-center gap-2">
            <span role="status" className="text-xs text-fg-secondary">
              {copied === 'done' ? 'Copied' : copied === 'failed' ? 'Could not copy' : ''}
            </span>
            <button type="button" onClick={() => void copy()} className="btn btn-secondary btn-sm">
              Copy
            </button>
          </span>
        )}
      </figcaption>
      {example.note ? (
        <p className="field-hint text-sm">{example.note}</p>
      ) : (
        <>
          <pre
            tabIndex={0}
            aria-label={`Example: ${example.label}`}
            className={`overflow-auto whitespace-pre rounded-md bg-surface-subtle p-3 font-mono text-[0.8125rem] leading-6 ring-1 ring-inset ring-line ${
              long && !expanded ? 'max-h-[21.5rem] overflow-y-hidden' : 'max-h-[36rem]'
            }`}
          >
            {colour && example.text.length <= HIGHLIGHT_LIMIT
              ? lines.map((line, index) => (
                  <span key={index}>
                    {tokenizeJsonLine(line).map((token, tokenIndex) => (
                      <span key={tokenIndex} className={TOKEN_CLASS[token.kind]}>
                        {token.text}
                      </span>
                    ))}
                    {index < lines.length - 1 ? '\n' : ''}
                  </span>
                ))
              : example.text}
          </pre>
          {long && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
              className="link text-sm"
            >
              {expanded ? 'Show less' : `Show all ${lines.length} lines`}
            </button>
          )}
        </>
      )}
      {example.clipped && <p className="field-hint text-sm">The example was shortened.</p>}
    </figure>
  );
}

/** Whether the text is JSON worth colouring (an object or an array). */
function looksLikeJson(text: string): boolean {
  const start = text.trimStart()[0];
  return start === '{' || start === '[';
}
