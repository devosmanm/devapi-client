import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNavDisclosure } from './useNavDisclosure';

const DESKTOP = '(min-width: 961px)';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A stand-in for window.matchMedia whose width the test can change by hand. */
function stubScreenWidth() {
  let desktop = false;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === DESKTOP && desktop;
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return {
    listenerCount: () => listeners.size,
    resize(toDesktop: boolean) {
      desktop = toDesktop;
      act(() => listeners.forEach((listener) => listener()));
    },
  };
}

function Header() {
  const { open, close, toggle, rootRef, buttonRef, panelId } = useNavDisclosure(DESKTOP);
  return (
    <>
      <header ref={rootRef}>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
        >
          Menu
        </button>
        <div id={panelId}>
          <a href="#one" onClick={close}>
            One
          </a>
        </div>
      </header>
      <a href="#elsewhere">Elsewhere</a>
    </>
  );
}

const button = () => screen.getByRole('button', { name: 'Menu' });
const isOpen = () => button().getAttribute('aria-expanded') === 'true';

describe('useNavDisclosure', () => {
  it('opens and closes from the button, and ties the button to its panel', () => {
    stubScreenWidth();
    render(<Header />);

    expect(isOpen()).toBe(false);
    expect(document.getElementById(button().getAttribute('aria-controls') ?? '')).toBeTruthy();
    fireEvent.click(button());
    expect(isOpen()).toBe(true);
    fireEvent.click(button());
    expect(isOpen()).toBe(false);
  });

  it('closes on Escape and gives focus back to the button', () => {
    stubScreenWidth();
    render(<Header />);

    fireEvent.click(button());
    screen.getByRole('link', { name: 'One' }).focus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(button());
  });

  it('ignores other keys', () => {
    stubScreenWidth();
    render(<Header />);

    fireEvent.click(button());
    fireEvent.keyDown(document.body, { key: 'Enter' });
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(isOpen()).toBe(true);
  });

  it('closes when you press outside it, but not inside it', () => {
    stubScreenWidth();
    render(<Header />);

    fireEvent.click(button());
    fireEvent.pointerDown(screen.getByRole('link', { name: 'One' }));
    expect(isOpen()).toBe(true);
    fireEvent.pointerDown(screen.getByRole('link', { name: 'Elsewhere' }));
    expect(isOpen()).toBe(false);
  });

  it('closes when keyboard focus moves out of it, and stays open while it moves within', () => {
    stubScreenWidth();
    render(<Header />);

    fireEvent.click(button());
    act(() => screen.getByRole('link', { name: 'One' }).focus());
    expect(isOpen()).toBe(true);
    act(() => screen.getByRole('link', { name: 'Elsewhere' }).focus());
    expect(isOpen()).toBe(false);
  });

  it('closes when the window grows into the wide layout, where the menu is not used', () => {
    const screenWidth = stubScreenWidth();
    render(<Header />);

    fireEvent.click(button());
    screenWidth.resize(false);
    expect(isOpen()).toBe(true);
    screenWidth.resize(true);
    expect(isOpen()).toBe(false);
  });

  it('listens only while open, and stops when removed', () => {
    const screenWidth = stubScreenWidth();
    const removeListener = vi.spyOn(document, 'removeEventListener');
    const { unmount } = render(<Header />);

    expect(screenWidth.listenerCount()).toBe(0);
    fireEvent.click(button());
    expect(screenWidth.listenerCount()).toBe(1);
    fireEvent.click(button());
    expect(screenWidth.listenerCount()).toBe(0);

    fireEvent.click(button());
    unmount();
    expect(screenWidth.listenerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('focusin', expect.any(Function));
    removeListener.mockRestore();
  });

  it('still works where the browser has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<Header />);

    fireEvent.click(button());
    expect(isOpen()).toBe(true);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(isOpen()).toBe(false);
  });
});
