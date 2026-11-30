import { TOKEN_CLASS, tokenizeJsonLine } from '../../../lib/json-tokens';

// Colouring a very large body would create a huge number of elements, so it stays plain.
const HIGHLIGHT_LIMIT = 100_000;

type Props = {
  text: string;
  /** "json" colours keys, strings, numbers and true/false/null. */
  language: 'json' | 'text';
};

/**
 * Response text with line numbers. Only React text nodes are used (never HTML), so a body that
 * contains markup or script is shown as characters. The element labelled "Response body" holds
 * exactly the original text; the line numbers are a separate, hidden column.
 */
export function CodeView({ text, language }: Props) {
  const lines = text.split('\n');
  const highlight = language === 'json' && text.length <= HIGHLIGHT_LIMIT;

  return (
    <div
      role="region"
      aria-label="Scrollable response body"
      tabIndex={0}
      className="h-96 max-h-[70vh] min-h-24 resize-y overflow-auto rounded-md border border-line bg-surface-subtle font-mono text-[0.8125rem] leading-6"
    >
      <div className="flex min-w-max">
        {/* The gutter stays in view while a long line is scrolled sideways. */}
        <div
          aria-hidden
          className="sticky left-0 select-none whitespace-pre border-r border-line bg-surface-muted px-3 py-3 text-right text-xs leading-6 text-fg-muted"
        >
          {lines.map((_, index) => index + 1).join('\n')}
        </div>
        <pre aria-label="Response body" className="m-0 whitespace-pre px-4 py-3">
          {lines.map((line, index) => (
            <span key={index}>
              {highlight
                ? tokenizeJsonLine(line).map((token, tokenIndex) => (
                    <span key={tokenIndex} className={TOKEN_CLASS[token.kind]}>
                      {token.text}
                    </span>
                  ))
                : line}
              {index < lines.length - 1 ? '\n' : ''}
            </span>
          ))}
        </pre>
      </div>
    </div>
  );
}
