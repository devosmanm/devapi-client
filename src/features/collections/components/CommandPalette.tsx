import { useMemo, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModalDialog } from '../../../components/ModalDialog';
import { useCollectionTree } from '../hooks/useCollections';
import { searchItems, type SearchItem } from '../tree-utils';
import { MethodBadge } from '../../../components/MethodBadge';
import { SEARCH_MAX } from '../../../lib/limits';

const KIND_LABEL: Record<SearchItem['kind'], string> = {
  collection: 'Collection',
  folder: 'Folder',
  request: 'Request',
};

/**
 * "Search requests and collections" (Ctrl+K). Searches the tree that is already loaded, so it
 * needs no extra requests. Type, move with the arrow keys, press Enter to open, Escape to close.
 */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { data, isPending, isError } = useCollectionTree();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(() => (data ? searchItems(data, query) : []), [data, query]);
  const current = results[Math.min(active, Math.max(results.length - 1, 0))];

  function open(item: SearchItem | undefined) {
    if (!item) return;
    onClose();
    void navigate(item.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((value) => (value + step + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      open(current);
    }
  }

  return (
    <ModalDialog label="Search" role="dialog" wide top onDismiss={onClose}>
      <label htmlFor="palette-input" className="sr-only">
        Search requests and collections
      </label>
      <div className="pr-10">
        <input
          id="palette-input"
          maxLength={SEARCH_MAX}
          data-autofocus
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-results"
          aria-activedescendant={current ? `palette-option-${current.id}` : undefined}
          aria-autocomplete="list"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search requests, folders and collections…"
          autoComplete="off"
          spellCheck={false}
          className="input"
        />
      </div>

      <div className="mt-3 max-h-80 overflow-y-auto">
        {isPending ? (
          <p role="status" className="p-2 text-sm text-fg-secondary">
            Loading…
          </p>
        ) : isError ? (
          <p role="alert" className="p-2 text-sm text-danger">
            Could not load your collections, so there is nothing to search yet.
          </p>
        ) : results.length === 0 ? (
          <p role="status" className="p-2 text-sm text-fg-secondary">
            No matches for “{query.trim()}”.
          </p>
        ) : (
          <ul id="palette-results" role="listbox" aria-label="Results" className="space-y-0.5">
            {results.map((item) => (
              <li
                key={`${item.kind}:${item.id}`}
                id={`palette-option-${item.id}`}
                role="option"
                aria-selected={item.id === current?.id}
                onClick={() => open(item)}
                onMouseMove={() => setActive(results.indexOf(item))}
                className={`flex cursor-pointer items-center gap-3 rounded-md border-l-2 px-2 py-1.5 text-sm ${
                  item.id === current?.id
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-transparent text-neutral-800'
                }`}
              >
                {item.method ? (
                  <MethodBadge method={item.method} />
                ) : (
                  <span className="min-w-[3.25rem] text-xs text-fg-muted">
                    {KIND_LABEL[item.kind]}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                {item.detail && (
                  <span className="max-w-[40%] truncate text-xs text-fg-muted">{item.detail}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="field-hint mt-3 text-xs">
        ↑ ↓ to move · Enter to open · Esc to close
        {query.trim() === '' ? ' · Showing collections. Type to search everything.' : ''}
      </p>
    </ModalDialog>
  );
}
