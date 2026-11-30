import { describe, expect, it } from 'vitest';
import {
  countRequests,
  filterTree,
  findFolder,
  findRequest,
  folderOptions,
  folderSiblings,
  orderAfterMove,
  requestSiblings,
  searchItems,
} from './tree-utils';
import type { CollectionNode } from './types';

const tree: CollectionNode[] = [
  {
    id: 'c1',
    name: 'Users API',
    description: null,
    sortOrder: 0,
    requests: [{ id: 'r1', name: 'List users', method: 'GET', sortOrder: 0 }],
    folders: [
      {
        id: 'f1',
        name: 'Auth',
        sortOrder: 0,
        requests: [{ id: 'r2', name: 'Login', method: 'POST', sortOrder: 0 }],
        folders: [
          {
            id: 'f2',
            name: 'Tokens',
            sortOrder: 0,
            folders: [],
            requests: [{ id: 'r3', name: 'Refresh', method: 'POST', sortOrder: 0 }],
          },
        ],
      },
    ],
  },
  {
    id: 'c2',
    name: 'Billing',
    description: null,
    sortOrder: 1,
    folders: [],
    requests: [{ id: 'r4', name: 'Invoices', method: 'GET', sortOrder: 0 }],
  },
];

describe('findFolder / findRequest', () => {
  it('returns the collection and the folders on the way', () => {
    const found = findFolder(tree, 'f2');
    expect(found?.collection.id).toBe('c1');
    expect(found?.folderPath.map((folder) => folder.name)).toEqual(['Auth', 'Tokens']);
    expect(found?.folder.id).toBe('f2');
  });

  it('finds a request at the collection root and inside nested folders', () => {
    expect(findRequest(tree, 'r1')?.folderPath).toEqual([]);
    expect(findRequest(tree, 'r3')?.folderPath.map((folder) => folder.id)).toEqual(['f1', 'f2']);
    expect(findRequest(tree, 'r4')?.collection.id).toBe('c2');
  });

  it('returns undefined for ids that are not in the tree', () => {
    expect(findFolder(tree, 'nope')).toBeUndefined();
    expect(findRequest(tree, 'nope')).toBeUndefined();
  });
});

describe('countRequests', () => {
  it('counts requests in nested folders too', () => {
    expect(countRequests(tree[0]!)).toBe(3);
    expect(countRequests(tree[1]!)).toBe(1);
  });
});

describe('filterTree', () => {
  it('returns everything for an empty or blank query', () => {
    expect(filterTree(tree, '')).toBe(tree);
    expect(filterTree(tree, '   ')).toBe(tree);
  });

  it('keeps only the matching request and the folders that lead to it', () => {
    const result = filterTree(tree, 'refresh');
    expect(result).toHaveLength(1);
    expect(result[0]?.requests).toEqual([]);
    expect(result[0]?.folders[0]?.requests).toEqual([]);
    expect(result[0]?.folders[0]?.folders[0]?.requests.map((r) => r.id)).toEqual(['r3']);
  });

  it('keeps a whole folder when its own name matches', () => {
    const result = filterTree(tree, 'auth');
    expect(result[0]?.folders[0]?.requests.map((r) => r.id)).toEqual(['r2']);
    expect(result[0]?.folders[0]?.folders).toHaveLength(1);
  });

  it('matches the HTTP method and ignores case', () => {
    const result = filterTree(tree, 'post');
    expect(result.map((collection) => collection.id)).toEqual(['c1']);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterTree(tree, 'zzz')).toEqual([]);
  });
});

describe('searchItems', () => {
  it('lists collections when there is no text', () => {
    expect(searchItems(tree, '').map((item) => item.label)).toEqual(['Users API', 'Billing']);
  });

  it('ranks names that start with the text before names that only contain it', () => {
    const items = searchItems(tree, 're');
    // "Refresh" starts with "re"; "Tokens"/"Users API" do not. Names starting with it come first.
    expect(items[0]?.label).toBe('Refresh');
  });

  it('finds by location and by method, and gives each item its address', () => {
    expect(searchItems(tree, 'tokens').map((item) => item.href)).toEqual([
      '/folders/f2',
      '/requests/r3',
    ]);
    const post = searchItems(tree, 'post');
    expect(post.map((item) => item.id).sort()).toEqual(['r2', 'r3']);
    expect(post.every((item) => item.kind === 'request')).toBe(true);
  });

  it('shows where an item lives and respects the limit', () => {
    expect(searchItems(tree, 'refresh')[0]?.detail).toBe('Users API / Auth / Tokens');
    expect(searchItems(tree, 'a', 2)).toHaveLength(2);
    expect(searchItems(tree, 'zzz')).toEqual([]);
  });
});

describe('orderAfterMove', () => {
  const items = (...orders: number[]) =>
    orders.map((sortOrder, index) => ({ id: `i${index}`, sortOrder }));

  it('gives the whole new order after swapping an item with the one above or below it', () => {
    expect(orderAfterMove(items(0, 1, 2), 'i1', 'up')).toEqual(['i1', 'i0', 'i2']);
    expect(orderAfterMove(items(0, 1, 2), 'i1', 'down')).toEqual(['i0', 'i2', 'i1']);
  });

  it('returns nothing at either end, or for an item that is not there', () => {
    expect(orderAfterMove(items(0, 1, 2), 'i0', 'up')).toBeNull();
    expect(orderAfterMove(items(0, 1, 2), 'i2', 'down')).toBeNull();
    expect(orderAfterMove(items(0, 1, 2), 'missing', 'up')).toBeNull();
  });

  it('works from the shown order even when the saved numbers are tied or have gaps', () => {
    // Shown order is i0, i1, i2 although all three are saved as 5.
    expect(orderAfterMove(items(5, 5, 5), 'i2', 'up')).toEqual(['i0', 'i2', 'i1']);
  });

  it('does not change the list it was given', () => {
    const list = items(0, 1, 2);
    orderAfterMove(list, 'i0', 'down');
    expect(list.map((item) => item.id)).toEqual(['i0', 'i1', 'i2']);
  });
});

describe('folderSiblings / requestSiblings', () => {
  it('give the items next to something and its position', () => {
    expect(folderSiblings(tree, 'f2')?.index).toBe(0);
    expect(folderSiblings(tree, 'f1')?.siblings.map((folder) => folder.id)).toEqual(['f1']);
    expect(requestSiblings(tree, 'r3')?.siblings.map((request) => request.id)).toEqual(['r3']);
    expect(requestSiblings(tree, 'r1')?.siblings.map((request) => request.id)).toEqual(['r1']);
    expect(folderSiblings(tree, 'nope')).toBeUndefined();
    expect(requestSiblings(tree, 'nope')).toBeUndefined();
  });
});

describe('folderOptions', () => {
  it('lists folders by path and leaves out an excluded folder with everything inside it', () => {
    const folders = tree[0]!.folders;
    expect(folderOptions(folders).map((option) => option.label)).toEqual(['Auth', 'Auth / Tokens']);
    expect(folderOptions(folders, 'f1')).toEqual([]);
    expect(folderOptions(folders, 'f2').map((option) => option.id)).toEqual(['f1']);
  });
});
