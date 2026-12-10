import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

type MenuProps = {
  /** Accessible name of the button that opens the menu. */
  label: string;
  /** What the button shows. Icon-only triggers are fine because `label` names them. */
  trigger: ReactNode;
  align?: 'left' | 'right';
  triggerClassName?: string;
  /** A tooltip for the button (useful when it shows only an icon). */
  title?: string;
  children: ReactNode;
};

const ITEM = '[role="menuitem"]:not([disabled])';

/**
 * A dropdown menu that works by mouse and keyboard: Enter/Space/ArrowDown opens it, arrows move,
 * Home/End jump, Escape closes and returns focus to the button, Tab or an outside click closes.
 * Picking an item closes the menu.
 */
export function Menu({
  label,
  trigger,
  align = 'right',
  triggerClassName = 'btn btn-ghost btn-sm',
  title,
  children,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  // Focus the first item when the menu opens.
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>(ITEM)?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function closeAndRefocus() {
    setOpen(false);
    button.current?.focus();
  }

  function onButtonKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    }
  }

  function onPanelKeyDown(event: KeyboardEvent) {
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (index: number) => {
      event.preventDefault();
      items[(index + items.length) % items.length]?.focus();
    };
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(items.length - 1);
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeAndRefocus();
    } else if (event.key === 'Tab') setOpen(false);
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={onButtonKeyDown}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onPanelKeyDown}
          onClick={() => setOpen(false)}
          className={`app-menu-panel absolute z-30 mt-1 flex w-44 flex-col rounded-lg border border-line bg-surface p-1 text-sm shadow-md ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

const itemClass = (danger: boolean) =>
  `rounded-md px-2 py-1.5 text-left focus:outline-none ${
    danger
      ? 'text-danger hover:bg-danger-soft focus:bg-danger-soft'
      : 'text-neutral-800 hover:bg-brand-50 hover:text-brand-700 focus:bg-brand-50 focus:text-brand-700'
  }`;

export function MenuItem({
  onSelect,
  danger = false,
  disabled = false,
  children,
}: {
  onSelect: () => void;
  danger?: boolean;
  /** A disabled item is shown but cannot be chosen, and arrow keys skip it. */
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      disabled={disabled}
      onClick={onSelect}
      className={`${itemClass(danger)} disabled:cursor-not-allowed disabled:text-neutral-400 disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  );
}

export function MenuLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link role="menuitem" tabIndex={-1} to={to} className={itemClass(false)}>
      {children}
    </Link>
  );
}
