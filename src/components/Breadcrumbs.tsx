import { Link } from 'react-router-dom';

export type Crumb = { label: string; to?: string };

/** Where you are: the last crumb is the current page and is not a link. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-fg-secondary">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => (
          <li key={`${index}:${item.label}`} className="flex items-center gap-1">
            {index > 0 && <span aria-hidden>/</span>}
            {item.to && index < items.length - 1 ? (
              <Link to={item.to} className="link">
                {item.label}
              </Link>
            ) : (
              <span aria-current={index === items.length - 1 ? 'page' : undefined}>
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
