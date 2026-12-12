import { useCallback, useEffect, useId, useRef, useState } from 'react';

/**
 * The open/closed state of a small-screen navigation menu (a "disclosure": one button that shows
 * or hides a list of links). It closes when:
 *  - Escape is pressed (focus goes back to the button),
 *  - a click or tap lands outside the header that holds it,
 *  - keyboard focus leaves it,
 *  - the window grows past the small-screen layout, where the menu is not used.
 *
 * Attach `rootRef` to the element that holds both the button and the panel, `buttonRef` to the
 * button, and give the panel `id={panelId}`.
 */
export function useNavDisclosure(desktopQuery: string) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((value) => !value), []);

  useEffect(() => {
    if (!open) return;

    const outside = (target: EventTarget | null) =>
      !rootRef.current || !(target instanceof Node) || !rootRef.current.contains(target);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (outside(event.target)) setOpen(false);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (outside(event.target)) setOpen(false);
    };

    const desktop = window.matchMedia?.(desktopQuery);
    const onLayoutChange = () => {
      if (desktop?.matches) setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    desktop?.addEventListener('change', onLayoutChange);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      desktop?.removeEventListener('change', onLayoutChange);
    };
  }, [open, desktopQuery]);

  return { open, close, toggle, rootRef, buttonRef, panelId };
}
