import type { ReactNode } from 'react';

/** Says what belongs here and offers one clear next action. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="card border-dashed p-8 text-center">
      <h2 className="text-base font-semibold">{title}</h2>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-fg-secondary">{children}</p>}
      {action && <div className="mt-4 flex justify-center gap-2">{action}</div>}
    </section>
  );
}
