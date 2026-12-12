import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../test/render-app';
import { faqItems, includedGroups, navLinks } from './content';
import { inlineCode, stagger } from './text';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('data-theme');
});

/** A stand-in for the browser's IntersectionObserver that the test can fire by hand. */
class FakeObserver {
  static instances: FakeObserver[] = [];
  observed = new Set<Element>();
  disconnect = vi.fn();
  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeObserver.instances.push(this);
  }
  observe(element: Element) {
    this.observed.add(element);
  }
  unobserve(element: Element) {
    this.observed.delete(element);
  }
  show(element: Element) {
    this.callback(
      [{ isIntersecting: true, target: element } as unknown as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

function useFakeObserver() {
  FakeObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeObserver);
}

function askForReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe('public welcome page (at /welcome)', () => {
  it('shows the product overview without a session, with one main heading', () => {
    renderApp('/welcome');

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe('Build, send and test APIs in one workspace');
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('contentinfo')).toBeTruthy();
    // Every section is named by its own heading.
    for (const name of [
      'Less hunting. More checking.',
      'Bring your Postman collections with you',
      'Everything for a request, in one place',
      'What’s included',
      'Careful with your keys, and with other people’s servers',
      'Frequently asked questions',
      'Ready to try your first request?',
    ]) {
      expect(screen.getByRole('region', { name })).toBeTruthy();
    }
  });

  it('sends account actions to the existing sign-in and register screens', () => {
    renderApp('/welcome');

    const signIn = screen.getAllByRole('link', { name: 'Sign in' });
    expect(signIn.length).toBeGreaterThan(0);
    expect(signIn.every((link) => link.getAttribute('href') === '/login')).toBe(true);
    const register = screen.getAllByRole('link', { name: /^Create (an )?account/ });
    expect(register.length).toBeGreaterThanOrEqual(3);
    expect(register.every((link) => link.getAttribute('href') === '/register')).toBe(true);
  });

  it('is keyboard friendly: a skip link, and in-page links that all point at a real section', () => {
    const { container } = renderApp('/welcome');

    expect(
      screen.getByRole('link', { name: 'Skip to the main content' }).getAttribute('href'),
    ).toBe('#welcome-main');
    expect(container.querySelector('#welcome-main')).toBeTruthy();
    const menu = screen.getByRole('navigation', { name: 'Page sections' });
    expect(within(menu).getAllByRole('link')).toHaveLength(navLinks.length);
    for (const link of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      const target = link.getAttribute('href') ?? '';
      expect(container.querySelector(target), `${target} has no section`).toBeTruthy();
    }
  });

  it('describes each picture of the app as one image for assistive technology', () => {
    renderApp('/welcome');

    expect(
      screen.getByRole('img', { name: /GET request to a sample address returns 200 OK/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /POST request with an authorization header/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Environments named development, staging/ }),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: /two passed and one failed/ })).toBeTruthy();
    expect(screen.getByRole('img', { name: /three requests passed and one failed/ })).toBeTruthy();
  });

  it('only says what the app does: the trial is conditional, scripts and private networks are out', () => {
    renderApp('/welcome');

    expect(screen.getByText(/Send up to 20 requests a day, when enabled/)).toBeTruthy();
    expect(screen.getByText(/never run or saved/, { selector: 'li' })).toBeTruthy();
    const safety = screen.getByRole('region', {
      name: 'Careful with your keys, and with other people’s servers',
    });
    expect(within(safety).getByText(/cannot be reached/)).toBeTruthy();
    expect(within(safety).getByText('localhost')).toBeTruthy();
    // The trial row of the table is conditional too.
    expect(
      screen.getByText(/Where the deployment enables it: up to 20 requests a day/),
    ).toBeTruthy();
    // Nothing is claimed about other products.
    expect(document.body.textContent).not.toMatch(/alternative|unlimited|free forever|#1/i);
  });

  it('lists every feature of the table under its group, with correct table structure', () => {
    renderApp('/welcome');

    const table = screen.getByRole('table', { name: /Features of DevAPI Studio/ });
    const head = table.querySelector('thead');
    if (!head) throw new Error('Expected a table head.');
    expect(
      within(head)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Feature', 'What you get']);
    // One body per group, each opening with a header that names the rows below it.
    expect(table.querySelectorAll('tbody')).toHaveLength(includedGroups.length);
    for (const group of includedGroups) {
      expect(within(table).getByRole('rowheader', { name: group.group })).toBeTruthy();
      for (const row of group.rows) {
        const cell = within(table).getByRole('rowheader', { name: row.feature });
        expect(cell.closest('tr')?.textContent).toContain(row.detail);
      }
    }
  });
});

describe('questions (accordion)', () => {
  it('starts closed, opens one answer at a time, and closes it again', () => {
    renderApp('/welcome');

    const buttons = faqItems.map((item) => screen.getByRole('button', { name: item.question }));
    expect(buttons.every((button) => button.getAttribute('aria-expanded') === 'false')).toBe(true);
    // A closed answer cannot be reached by keyboard or screen reader.
    for (const item of faqItems) {
      expect(document.getElementById(`faq-a-${item.id}`)?.hasAttribute('inert')).toBe(true);
    }

    const [first, second] = buttons;
    if (!first || !second) throw new Error('Expected at least two questions.');
    fireEvent.click(first);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById('faq-a-trial')?.hasAttribute('inert')).toBe(false);
    expect(
      within(screen.getByRole('region', { name: faqItems[0].question })).getByText(
        /Redirects are not followed in the trial/,
      ),
    ).toBeTruthy();

    fireEvent.click(second);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(second);
    expect(second.getAttribute('aria-expanded')).toBe('false');
  });

  it('points each question at its answer, and each answer back at its question', () => {
    renderApp('/welcome');

    for (const item of faqItems) {
      const button = screen.getByRole('button', { name: item.question });
      const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
      expect(panel?.getAttribute('aria-labelledby')).toBe(button.id);
    }
  });
});

describe('motion', () => {
  it('reveals sections as they come into view, once, and stops watching them', () => {
    useFakeObserver();
    const { container } = renderApp('/welcome');

    const page = container.querySelector('.welcome-page');
    expect(page?.classList.contains('welcome-motion')).toBe(true);
    const observer = FakeObserver.instances[0];
    if (!observer) throw new Error('The page did not start watching for sections.');
    const targets = Array.from(container.querySelectorAll('[data-reveal]'));
    expect(targets.length).toBeGreaterThan(15);
    expect(observer.observed.size).toBe(targets.length);

    const card = container.querySelector('.welcome-card');
    if (!card) throw new Error('Expected a card.');
    expect(card.classList.contains('is-visible')).toBe(false);
    act(() => observer.show(card));
    expect(card.classList.contains('is-visible')).toBe(true);
    expect(observer.observed.has(card)).toBe(false);
  });

  it('shows what a fast scroll or an anchor jump passed without it ever intersecting', () => {
    useFakeObserver();
    const { container } = renderApp('/welcome');

    expect(container.querySelectorAll('[data-reveal].is-visible')).toHaveLength(0);
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    const targets = container.querySelectorAll('[data-reveal]');
    expect(container.querySelectorAll('[data-reveal].is-visible')).toHaveLength(targets.length);
  });

  it('adds no motion at all when the visitor asks for reduced motion', () => {
    useFakeObserver();
    askForReducedMotion(true);
    const { container } = renderApp('/welcome');

    expect(container.querySelector('.welcome-page')?.classList.contains('welcome-motion')).toBe(
      false,
    );
    expect(FakeObserver.instances).toHaveLength(0);
    // The content is all there to read.
    expect(screen.getByRole('heading', { name: 'Less hunting. More checking.' })).toBeTruthy();
  });

  it('stays fully readable in a browser with no IntersectionObserver', () => {
    askForReducedMotion(false);
    const { container } = renderApp('/welcome');

    expect(container.querySelector('.welcome-page')?.classList.contains('welcome-motion')).toBe(
      false,
    );
  });

  it('stops watching when the page is left', () => {
    useFakeObserver();
    renderApp('/welcome');
    const observer = FakeObserver.instances[0];

    cleanup();
    expect(observer?.disconnect).toHaveBeenCalled();
  });

  it('shadows the header once the page is scrolled, shows progress and marks the current section', () => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    const { container } = renderApp('/welcome');
    const header = container.querySelector('.welcome-header');
    const progress = container.querySelector<HTMLElement>('.welcome-progress');
    expect(header?.classList.contains('is-scrolled')).toBe(false);

    // jsdom has no layout: put the "why" section under the header.
    const why = container.querySelector('#why');
    if (!why) throw new Error('Expected the why section.');
    why.getBoundingClientRect = () => ({ top: 40, bottom: 600 }) as DOMRect;
    Object.defineProperty(window, 'scrollY', { value: 120, configurable: true });
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });

    expect(header?.classList.contains('is-scrolled')).toBe(true);
    expect(progress?.style.getPropertyValue('--welcome-progress')).not.toBe('');
    // The header's links and the small-screen menu's links both mark the same section.
    for (const name of ['Page sections', 'Page sections menu']) {
      const nav = screen.getByRole('navigation', { name });
      expect(within(nav).getByRole('link', { current: 'location' }).textContent).toBe('Why');
    }
    expect(
      screen
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'location'),
    ).toHaveLength(2);
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });

  it('fades the colours for a moment when the theme changes', async () => {
    const { container } = renderApp('/welcome');
    const page = container.querySelector('.welcome-page');

    act(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await waitFor(() => expect(page?.classList.contains('welcome-theme-fade')).toBe(true));
  });
});

describe('text helpers', () => {
  it('shows text between backticks in the code font and leaves the rest alone', () => {
    const html = renderToStaticMarkup(<p>{inlineCode('Use `localhost` here, not there.')}</p>);
    expect(html).toBe('<p>Use <code class="welcome-code">localhost</code> here, not there.</p>');
  });

  it('delays each item of a group a little more, and stops at five steps', () => {
    expect(stagger(0)).toEqual({ '--d': '0ms' });
    expect(stagger(2, 100)).toEqual({ '--d': '200ms' });
    expect(stagger(40)).toEqual({ '--d': '400ms' });
  });
});

describe('welcome page menu for small screens', () => {
  const menuButton = () => screen.getByRole('button', { name: 'Menu' });
  const panel = () => {
    const id = menuButton().getAttribute('aria-controls') ?? '';
    const element = document.getElementById(id);
    if (!element) throw new Error('The menu button does not point at a panel.');
    return element;
  };

  it('has a menu button that controls a panel holding every section link and the account actions', () => {
    renderApp('/welcome');

    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    const menu = within(panel()).getByRole('navigation', { name: 'Page sections menu' });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(navLinks.map((link) => link.label));
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(navLinks.map((link) => link.href));
    expect(within(panel()).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login',
    );
    expect(within(panel()).getByRole('link', { name: 'Create account' }).getAttribute('href')).toBe(
      '/register',
    );
  });

  it('keeps the panel out of reach until the menu is open', () => {
    renderApp('/welcome');

    expect(panel().hasAttribute('inert')).toBe(true);
    fireEvent.click(menuButton());
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
    expect(panel().hasAttribute('inert')).toBe(false);
    expect(document.querySelector('.welcome-header')?.getAttribute('data-menu-open')).toBe('true');
    fireEvent.click(menuButton());
    expect(panel().hasAttribute('inert')).toBe(true);
  });

  it('closes after you pick a section, or press Escape (and focus returns to the button)', () => {
    renderApp('/welcome');

    fireEvent.click(menuButton());
    fireEvent.click(within(panel()).getByRole('link', { name: navLinks[1]?.label ?? '' }));
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(menuButton());
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menuButton());
  });

  it('does not touch the classes the scroll script puts on the header', () => {
    renderApp('/welcome');
    const header = document.querySelector('.welcome-header');
    header?.classList.add('is-scrolled');

    fireEvent.click(menuButton());
    fireEvent.click(menuButton());

    expect(header?.classList.contains('is-scrolled')).toBe(true);
  });
});
