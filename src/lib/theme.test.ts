import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initTheme, readPreference, resolveTheme, setPreference, THEME_STORAGE_KEY } from './theme';

const html = () => document.documentElement.dataset['theme'];

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset['theme'];
});
afterEach(() => {
  window.localStorage.clear();
});

describe('theme preference', () => {
  it('follows the device when nothing was chosen', () => {
    expect(readPreference()).toBe('system');
  });

  it('saves a choice in this browser and applies it to the page at once', () => {
    setPreference('dark');
    expect(html()).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    setPreference('light');
    expect(html()).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('applies the saved choice when the app opens again', () => {
    setPreference('dark');
    delete document.documentElement.dataset['theme'];
    initTheme();
    expect(html()).toBe('dark');
  });

  it('resolves "system" to light where the browser cannot say', () => {
    expect(resolveTheme('system')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
  });
});

describe('when the browser refuses to save', () => {
  it('still applies the choice for this visit', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setPreference('dark');
    expect(html()).toBe('dark');
    expect(readPreference()).toBe('dark');
    spy.mockRestore();
    setPreference('system'); // saved again, so the in-memory fallback is dropped
    expect(readPreference()).toBe('system');
  });
});
