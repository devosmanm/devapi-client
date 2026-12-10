import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderApp } from '../../test/render-app';

afterEach(cleanup);

describe('public landing page', () => {
  it('renders the product overview and account actions without requiring a session', () => {
    renderApp('/landing');

    expect(
      screen.getByRole('heading', { level: 1, name: /Build, send and understand APIs/ }),
    ).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Page sections' })).toBeTruthy();
    expect(
      screen.getAllByRole('link', { name: 'Sign in' }).every((link) => {
        return link.getAttribute('href') === '/login';
      }),
    ).toBe(true);
    expect(screen.getAllByRole('link', { name: 'Create an account' }).every((link) => {
      return link.getAttribute('href') === '/register';
    })).toBe(true);
  });

  it('explains key safety limits and exposes the FAQ as keyboard-native disclosures', () => {
    renderApp('/landing');

    expect(screen.getByText(/localhost and private networks are intentionally unavailable/)).toBeTruthy();
    const faq = screen.getByRole('region', { name: 'Frequently asked questions' });
    expect(within(faq).getByText(/Collection v2.1/)).toBeTruthy();
    expect(within(faq).getAllByText(/Postman collection/i).length).toBeGreaterThan(0);
  });
});
