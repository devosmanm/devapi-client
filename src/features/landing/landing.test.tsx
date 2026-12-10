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
    expect(within(faq).getByText(/not part of this app/)).toBeTruthy();
    expect(within(faq).getByText(/Trial requests do not follow redirects/)).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /protected API credentials and request safeguards/ }),
    ).toBeTruthy();
    expect(
      within(faq).getByRole('img', { name: /frequently asked questions and help topics/ }),
    ).toBeTruthy();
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
});
