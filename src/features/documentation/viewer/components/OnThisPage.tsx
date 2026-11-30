import { useEffect, useState, type RefObject } from 'react';

export type OutlineItem = { id: string; label: string; level: 1 | 2 };

const MAX_ITEMS = 60;
const MAX_LABEL = 60;

/**
 * The parts of the page on show, read from the page itself: every element that has an id and a
 * `data-toc` marker. Reading what is really there means the list can never disagree with the content.
 * Labels come from the document (a response status, a scheme name), so they are shortened and are
 * only ever shown as text.
 */
export function useOutline(container: RefObject<HTMLElement | null>, key: string): OutlineItem[] {
  const [items, setItems] = useState<OutlineItem[]>([]);
  useEffect(() => {
    const root = container.current;
    if (!root) {
      setItems([]);
      return;
    }
    const found = [...root.querySelectorAll<HTMLElement>('[data-toc]')]
      .filter((node) => node.id !== '')
      .slice(0, MAX_ITEMS)
      .map((node) => ({
        id: node.id,
        label: (node.dataset['toc'] ?? '').slice(0, MAX_LABEL),
        level: node.dataset['tocLevel'] === '2' ? (2 as const) : (1 as const),
      }));
    setItems(found);
  }, [container, key]);
  return items;
}

/**
 * Which listed part is near the top of the screen. The browser's own IntersectionObserver is used;
 * where it does not exist (tests), the first part counts as current.
 */
export function useActiveId(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const signature = ids.join('|');
  useEffect(() => {
    const list = signature === '' ? [] : signature.split('|');
    setActive(list[0] ?? null);
    if (list.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const visible = new Set<string>();
    // Only the top part of the screen counts, so the current part is the one being read.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // The last one in page order, so a response is preferred over the Responses part around it.
        const current = [...list].reverse().find((id) => visible.has(id));
        if (current) setActive(current);
      },
      { rootMargin: '0px 0px -65% 0px' },
    );
    for (const id of list) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [signature]);
  return active;
}

/** A list of jump links to the parts of the page. Buttons that scroll: the address does not change. */
export function OnThisPage({ items, activeId }: { items: OutlineItem[]; activeId: string | null }) {
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
  return (
    <nav aria-label="On this page">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
        On this page
      </p>
      <ul className="space-y-0.5 border-l border-line">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => jump(item.id)}
              aria-current={item.id === activeId ? 'location' : undefined}
              className={`-ml-px block w-full truncate border-l-2 py-1 text-left text-sm transition-colors hover:text-brand-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 ${
                item.level === 2 ? 'pl-6' : 'pl-3'
              } ${
                item.id === activeId
                  ? 'border-brand-600 font-medium text-brand-800'
                  : 'border-transparent text-fg-secondary'
              }`}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
