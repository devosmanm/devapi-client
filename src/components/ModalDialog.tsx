import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { CloseIcon } from './icons';

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select, textarea';

/**
 * A modal dialog. It moves focus inside when it opens, keeps Tab inside while open, and puts focus
 * back where it was on close. Mark the safest button with `data-autofocus`; without one, focus
 * starts on the cross in the top-right corner, which every dialog has.
 *
 * - Escape always dismisses it, wherever focus is (not only while focus is inside the dialog).
 * - role "dialog" (tools such as search and pickers) also closes when the dimmed area outside it is
 *   clicked.
 * - role "alertdialog" asks for a decision, so a stray click outside never answers it.
 */
export function ModalDialog({
  label,
  onDismiss,
  role = 'alertdialog',
  wide = false,
  top = false,
  children,
}: {
  label: string;
  onDismiss: () => void;
  /** "alertdialog" asks for a decision; "dialog" is for tools such as search. */
  role?: 'alertdialog' | 'dialog';
  wide?: boolean;
  /** Align near the top of the screen instead of the middle. */
  top?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  // Kept in a ref so a new onDismiss function on each render does not re-run the effects.
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const target = panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? close.current;
    target?.focus();
    return () => before?.focus?.();
  }, []);

  // Escape works even when focus has left the dialog (for example after clicking its background).
  useEffect(() => {
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      dismiss.current();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      onMouseDown={(event) => {
        // Only a click on the dimmed area itself, not one that started inside the dialog.
        if (role === 'dialog' && event.target === event.currentTarget) dismiss.current();
      }}
      className={`app-dialog-backdrop fixed inset-0 z-50 flex justify-center bg-black/40 p-4 ${top ? 'items-start pt-[12vh]' : 'items-center'}`}
    >
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={`app-dialog-panel card relative w-full p-5 shadow-md [&>p:first-child]:pr-10 [&_h2]:pr-10 ${wide ? 'max-w-xl' : 'max-w-md'}`}
      >
        {children}
        <button
          ref={close}
          type="button"
          aria-label="Close"
          title="Close"
          onClick={() => dismiss.current()}
          className="absolute right-3 top-3 inline-flex size-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}
