/** A grey placeholder block shown while data loads. Decorative: the parent carries role="status". */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-md bg-surface-muted ${className}`} />;
}

/** A loading placeholder for a page or panel. The text is read out; the blocks are decorative. */
export function LoadingState({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="space-y-3" aria-busy="true">
      <p className="text-sm text-fg-secondary">{label}</p>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
}
