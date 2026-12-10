import { cleanup, configure, fireEvent, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, SESSION } from '../../test/render-app';
import { findTopic, GROUPS, TOPICS } from './content';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = (path: string) => {
  mockApi({ 'GET /api/v1/auth/me': { body: { data: SESSION } } });
  renderApp(path);
};

describe('the help content', () => {
  it('gives every topic a unique name, a one-sentence summary and something to say', () => {
    const ids = TOPICS.map((topic) => topic.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of TOPICS) {
      expect(topic.id, topic.title).toMatch(/^[a-z0-9-]+$/);
      expect(topic.summary.length, topic.id).toBeGreaterThan(20);
      expect(topic.summary.length, topic.id).toBeLessThan(160);
      expect(topic.blocks.length, topic.id).toBeGreaterThan(0);
    }
    expect(GROUPS.length).toBeGreaterThan(3);
  });

  it('closes every mark it opens, and keeps marks out of titles and summaries', () => {
    const marks = /\*\*[^*]+\*\*|`[^`]+`/g;
    for (const topic of TOPICS) {
      expect(`${topic.title} ${topic.summary}`, topic.id).not.toMatch(/\*\*|`/);
      for (const block of topic.blocks) {
        const strings =
          block.kind === 'steps' || block.kind === 'list'
            ? block.items
            : block.kind === 'table'
              ? block.rows.map(([, second]) => second)
              : block.kind === 'example'
                ? []
                : [block.text];
        for (const value of strings) {
          expect(value.replace(marks, ''), topic.id).not.toMatch(/\*\*|`/);
        }
      }
    }
  });
});

describe('the Help pages', () => {
  const topics = () => within(screen.getByRole('navigation', { name: 'Help topics' }));
  const title = (name: string) => screen.findByRole('heading', { name, level: 1 });
  const find = (value: string) =>
    fireEvent.change(screen.getByLabelText('Search the help'), { target: { value } });

  it('open from the main menu straight on the first topic, with every group beside it', async () => {
    open('/dashboard');
    fireEvent.click(await screen.findByRole('link', { name: 'Help' }));
    expect(await title((TOPICS[0] as (typeof TOPICS)[number]).title)).toBeTruthy();
    for (const group of GROUPS) {
      expect(topics().getByRole('heading', { name: group.title })).toBeTruthy();
    }
  });

  it('search the words of every topic, and Enter opens the first match', async () => {
    open('/help');
    await screen.findByLabelText('Search the help');
    find('backup codes');
    expect(topics().getByRole('link', { name: 'Two-step sign-in' })).toBeTruthy();
    expect(topics().queryByRole('link', { name: 'Import from Postman' })).toBeNull();
    fireEvent.submit(screen.getByRole('search'));
    expect(await title('Two-step sign-in')).toBeTruthy();
    find('zzzzz');
    expect(screen.getByText(/Nothing found/)).toBeTruthy();
  });

  it('show a topic, marked as the open one in the list', async () => {
    open('/help/environments');
    expect(await title('Environments and variables')).toBeTruthy();
    // An example is shown as written, curly brackets and all.
    expect(screen.getByText('{{baseUrl}}/users').tagName).toBe('PRE');
    const current = () => topics().getByRole('link', { current: 'page' }).textContent;
    expect(current()).toBe('Environments and variables');
    fireEvent.click(topics().getByRole('link', { name: 'Save values from a response' }));
    expect(await title('Save values from a response')).toBeTruthy();
    expect(current()).toBe('Save values from a response');
  });

  it('say when a topic does not exist', async () => {
    open('/help/nothing-here');
    expect((await screen.findByRole('alert')).textContent).toMatch(/no help page/);
  });
});

describe('the "?" beside a feature', () => {
  // As the app itself runs (main.tsx). Without this, a tooltip left behind after closing went unseen.
  beforeAll(() => configure({ reactStrictMode: true }));
  afterAll(() => configure({ reactStrictMode: false }));

  const tip = async () => {
    open('/history');
    await screen.findByRole('heading', { name: 'History', level: 1 });
    // The sidebar has a "?" too; this is the one beside the page's heading.
    return within(screen.getByRole('main')).getByRole('button', { name: 'More information' });
  };

  it('shows one sentence when pointed at or tabbed to', async () => {
    const button = await tip();
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.mouseEnter(button);
    expect(screen.getByRole('tooltip').textContent).toContain(findTopic('history')?.summary);
    expect(button.getAttribute('aria-describedby')).toBe(screen.getByRole('tooltip').id);
    fireEvent.mouseLeave(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.keyUp(button, { key: 'Tab' });
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('goes away when the pointer leaves, when the page scrolls, and after the pop-up', async () => {
    const button = await tip();
    fireEvent.mouseEnter(button);
    fireEvent.scroll(window);
    expect(screen.queryByRole('tooltip')).toBeNull();

    // A mouse press focuses the icon: that alone must not leave a tooltip behind.
    fireEvent.focus(button);
    expect(screen.queryByRole('tooltip')).toBeNull();

    button.focus();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    // Focus is back on the icon, but the tooltip is not.
    expect(document.activeElement).toBe(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
    // The same when the pop-up is closed from the keyboard.
    fireEvent.click(button);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.mouseEnter(button);
    fireEvent.mouseLeave(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('opens the explanation in place, with a link to the full page', async () => {
    const button = await tip();
    fireEvent.click(button);
    const dialog = within(screen.getByRole('dialog', { name: 'History' }));
    expect(dialog.getByText(/never keeps headers or content/)).toBeTruthy();
    // The page underneath is still there.
    expect(screen.getByRole('heading', { name: 'History', level: 1 })).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(button);
    fireEvent.click(screen.getByRole('link', { name: 'Open in Help' }));
    expect(await screen.findByRole('navigation', { name: 'Help topics' })).toBeTruthy();
  });
});
