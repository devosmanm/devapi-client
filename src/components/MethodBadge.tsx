/**
 * An HTTP method written out in full, coloured by method (see `.method-badge` in styles/index.css).
 * The word is always shown, so colour is never the only signal. `data-method` only selects the
 * colour; an unknown method (for example from an imported document) keeps the neutral colour.
 */
export function MethodBadge({ method, className = '' }: { method: string; className?: string }) {
  return (
    <span data-method={method.toUpperCase()} className={`method-badge ${className}`.trim()}>
      {method}
    </span>
  );
}
