import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderApp } from '../../test/render-app';

afterEach(cleanup);

describe('public landing page', () => {
  it('renders the product overview and account actions without requiring a session', () => {
    renderApp('/');

    expect(
      screen.getByRole('heading', { level: 1, name: /Send requests\.Trust the results\./ }),
    ).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Page sections' })).toBeTruthy();
    expect(
      screen.getAllByRole('link', { name: 'Sign in' }).every((link) => {
        return link.getAttribute('href') === '/login';
      }),
    ).toBe(true);
    expect(
      screen.getAllByRole('link', { name: 'Create an account' }).every((link) => {
        return link.getAttribute('href') === '/register';
      }),
    ).toBe(true);
  });

  it('explains key safety limits and exposes the FAQ as keyboard-native disclosures', () => {
    renderApp('/landing');

    expect(
      screen.getByText(/localhost and private-network destinations cannot be reached/i),
    ).toBeTruthy();
    const faq = screen.getByRole('region', { name: 'Good to know' });
    expect(within(faq).getByText(/Postman Collection v2\.1/)).toBeTruthy();
    expect(within(faq).getByText(/never keeps headers, bodies or query strings/)).toBeTruthy();
    expect(within(faq).getByText(/Trial requests do not follow redirects/)).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /protected API credentials and request safeguards/ }),
    ).toBeTruthy();
    expect(
      within(faq).getByRole('img', { name: /frequently asked questions and help topics/ }),
    ).toBeTruthy();
  });

  it('describes the daily trial and only features that are live', () => {
    renderApp('/');

    // The trial allowance renews every day, and the page says so in each place it gives the limits.
    expect(screen.getByText(/renewed daily/)).toBeTruthy();
    expect(screen.getByText(/renews every day at 00:00 UTC/)).toBeTruthy();
    expect(screen.getByText('Up to 20 requests a day')).toBeTruthy();
    const faq = screen.getByRole('region', { name: 'Good to know' });
    expect(within(faq).getByText(/starts again the next day, at 00:00 UTC/)).toBeTruthy();

    // The OpenAPI documentation module is not part of the live app, so the page must not offer it.
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/OpenAPI|API documentation|documenting/i);
    expect(screen.getByRole('heading', { level: 3, name: 'Automatic checks' })).toBeTruthy();
  });

  it('keeps only one FAQ answer open at a time', () => {
    renderApp('/landing');

    const faq = screen.getByRole('region', { name: 'Good to know' });
    const [firstSummary, secondSummary] = within(faq).getAllByText(
      /What can I try|Can I send requests/,
    );
    const firstItem = firstSummary?.closest('details');
    const secondItem = secondSummary?.closest('details');

    if (!firstSummary || !secondSummary || !firstItem || !secondItem) {
      throw new Error('Expected the first two FAQ disclosures.');
    }

    fireEvent.click(firstSummary);
    expect(firstItem.open).toBe(true);

    fireEvent.click(secondSummary);
    expect(firstItem.open).toBe(false);
    expect(secondItem.open).toBe(true);

    fireEvent.click(secondSummary);
    expect(secondItem.open).toBe(false);
  });

  it('supports audience tabs with clicks and the expected keyboard navigation', () => {
    renderApp('/');

    const developers = screen.getByRole('tab', { name: 'Developers' });
    const qaTesters = screen.getByRole('tab', { name: 'QA testers' });
    const learners = screen.getByRole('tab', { name: 'Learners' });

    fireEvent.click(qaTesters);
    expect(qaTesters.getAttribute('aria-selected')).toBe('true');
    expect(
      within(screen.getByRole('tabpanel', { name: 'QA testers' })).getByText(
        /Keep related requests in a collection or folder/,
      ),
    ).toBeTruthy();

    fireEvent.keyDown(qaTesters, { key: 'ArrowLeft' });
    expect(developers.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(developers);

    fireEvent.keyDown(developers, { key: 'End' });
    expect(learners.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(learners);

    fireEvent.keyDown(learners, { key: 'ArrowRight' });
    expect(developers.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(developers);

    fireEvent.keyDown(developers, { key: 'ArrowRight' });
    expect(qaTesters.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(qaTesters, { key: 'Home' });
    expect(developers.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(developers);
  });

  it('has a menu for small screens with the same section links and account actions', () => {
    renderApp('/');

    const button = screen.getByRole('button', { name: 'Menu' });
    const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
    if (!panel) throw new Error('The menu button does not point at a panel.');

    const links = (name: string) =>
      within(screen.getByRole('navigation', { name })).getAllByRole('link');
    expect(links('Page sections menu').map((link) => link.getAttribute('href'))).toEqual(
      links('Page sections').map((link) => link.getAttribute('href')),
    );
    expect(links('Page sections menu').map((link) => link.textContent)).toEqual([
      'Features',
      'Workflow',
      'Who it is for',
      'Safety',
      'Questions',
    ]);
    expect(within(panel).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/login',
    );
    expect(within(panel).getByRole('link', { name: 'Create account' }).getAttribute('href')).toBe(
      '/register',
    );

    // Closed, the panel cannot be reached; open, it can.
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hasAttribute('inert')).toBe(true);
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hasAttribute('inert')).toBe(false);

    // Choosing a section closes it; so does Escape, which also returns focus to the button.
    fireEvent.click(within(panel).getByRole('link', { name: 'Safety' }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('keeps the classes its scroll script puts on the header when the menu opens', () => {
    renderApp('/');
    const header = document.querySelector('.landing-header');
    header?.classList.add('is-scrolled', 'is-over-hero');

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));

    expect(header?.getAttribute('data-menu-open')).toBe('true');
    expect(header?.classList.contains('is-scrolled')).toBe(true);
    expect(header?.classList.contains('is-over-hero')).toBe(true);
  });
});
