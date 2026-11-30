import { describe, expect, it } from 'vitest';
import {
  attachRequest,
  closeTab,
  MAX_TABS,
  openDraft,
  openSaved,
  parseStoredTabs,
  serializeTabs,
  tabHref,
  toDraft,
  type Tab,
} from './tabs-state';

let counter = 0;
const key = () => `k${++counter}`;
const saved = (id: string, k = `k-${id}`): Tab => ({ key: k, requestId: id, target: null });

describe('opening tabs', () => {
  it('opens a saved request once and focuses it when it is already open', () => {
    const first = openSaved([], 'r1', key);
    expect(first.tabs).toHaveLength(1);
    expect(first.full).toBe(false);

    const again = openSaved(first.tabs, 'r1', key);
    expect(again.tabs).toBe(first.tabs);
    expect(again.key).toBe(first.key);
  });

  it('allows exactly 8 tabs, then refuses without closing anything', () => {
    let tabs: Tab[] = [];
    for (let i = 0; i < MAX_TABS; i += 1) {
      const result = openSaved(tabs, `r${i}`, key);
      expect(result.full).toBe(false);
      tabs = result.tabs;
    }
    expect(tabs).toHaveLength(8);

    const ninth = openSaved(tabs, 'r-extra', key);
    expect(ninth).toEqual({ tabs, key: null, full: true });
    // A request that is already open can still be focused when the limit is reached.
    expect(openSaved(tabs, 'r3', key).full).toBe(false);
    // Drafts count towards the limit too.
    expect(openDraft(tabs, null, key).full).toBe(true);
  });

  it('opens a draft with or without a target', () => {
    const target = { collectionId: 'c1', folderId: null };
    const withTarget = openDraft([], target, key);
    expect(withTarget.tabs[0]).toMatchObject({ requestId: null, target });
    expect(openDraft([], null, key).tabs[0]?.target).toBeNull();
  });
});

describe('closing tabs', () => {
  const tabs = [saved('a'), saved('b'), saved('c')];

  it('shows the tab to the right next, else the one to the left, else none', () => {
    expect(closeTab(tabs, 'k-b').next?.requestId).toBe('c');
    expect(closeTab(tabs, 'k-c').next?.requestId).toBe('b');
    expect(closeTab([saved('only')], 'k-only')).toEqual({ tabs: [], next: null });
  });

  it('ignores a tab that is not open', () => {
    expect(closeTab(tabs, 'nope')).toEqual({ tabs, next: null });
  });
});

describe('draft and saved conversions', () => {
  it('keeps the tab (and its place) when a draft is saved', () => {
    const draft = openDraft([saved('a')], { collectionId: 'c1', folderId: 'f1' }, () => 'd1').tabs;
    const after = attachRequest(draft, 'd1', 'r-new');
    expect(after.map((tab) => tab.key)).toEqual(['k-a', 'd1']);
    expect(after[1]?.requestId).toBe('r-new');
    expect(tabHref(after[1] as Tab)).toBe('/requests/r-new');
  });

  it('turns a request deleted elsewhere into a draft', () => {
    const after = toDraft([saved('a')], 'k-a', { collectionId: 'c1', folderId: null });
    expect(after[0]).toEqual({
      key: 'k-a',
      requestId: null,
      target: { collectionId: 'c1', folderId: null },
    });
    expect(tabHref(after[0] as Tab)).toBe('/requests/draft/k-a');
  });
});

describe('what is stored in the browser', () => {
  it('holds only the ids of saved requests and the active one', () => {
    const tabs: Tab[] = [saved('r1'), { key: 'd1', requestId: null, target: null }, saved('r2')];
    const text = serializeTabs(tabs, 'k-r2');
    expect(JSON.parse(text)).toEqual({ ids: ['r1', 'r2'], active: 'r2' });
    // Nothing but those two keys exists in what is written.
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(['active', 'ids']);
  });

  it('never records a draft as the active tab', () => {
    const tabs: Tab[] = [saved('r1'), { key: 'd1', requestId: null, target: null }];
    expect(JSON.parse(serializeTabs(tabs, 'd1')).active).toBeNull();
  });

  it('reads back what it wrote', () => {
    const text = serializeTabs([saved('r1'), saved('r2')], 'k-r1');
    expect(parseStoredTabs(text)).toEqual({ ids: ['r1', 'r2'], active: 'r1' });
  });

  it('ignores missing, broken and wrongly shaped data', () => {
    const empty = { ids: [], active: null };
    for (const bad of [
      null,
      '',
      'not json',
      '[]',
      '"x"',
      '{"ids":"r1"}',
      '{"ids":{"0":"r1"}}',
      '{}',
    ]) {
      expect(parseStoredTabs(bad)).toEqual(empty);
    }
  });

  it('drops ids that are not plain ids, duplicates, and anything past the limit', () => {
    const text = JSON.stringify({
      ids: [
        'ok-1',
        'ok-1',
        '../../etc',
        '<script>',
        42,
        null,
        'with space',
        'ok-2',
        ...Array.from({ length: 20 }, (_, i) => `x${i}`),
      ],
      active: 'ok-2',
    });
    const result = parseStoredTabs(text);
    expect(result.ids.slice(0, 2)).toEqual(['ok-1', 'ok-2']);
    expect(result.ids).toHaveLength(MAX_TABS);
    expect(result.ids).not.toContain('../../etc');
    expect(result.active).toBe('ok-2');
  });

  it('forgets an active id that is not among the ids', () => {
    expect(parseStoredTabs('{"ids":["a"],"active":"b"}').active).toBeNull();
    expect(parseStoredTabs('{"ids":["a"],"active":5}').active).toBeNull();
  });
});
