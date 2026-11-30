import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MethodBadge } from './MethodBadge';

describe('MethodBadge', () => {
  it('writes the method out in full and marks it for its colour', () => {
    render(<MethodBadge method="DELETE" />);
    const badge = screen.getByText('DELETE');
    expect(badge.getAttribute('data-method')).toBe('DELETE');
    expect(badge.className).toContain('method-badge');
  });

  it('selects the colour without regard to case, and keeps the text as given', () => {
    render(<MethodBadge method="patch" className="extra" />);
    const badge = screen.getByText('patch');
    expect(badge.getAttribute('data-method')).toBe('PATCH');
    expect(badge.className).toContain('extra');
  });

  it('treats a hostile method as plain text', () => {
    render(<MethodBadge method={'<img src=x onerror=alert(1)>'} />);
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });
});
