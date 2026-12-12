import { useEffect } from 'react';
import { Outlet, useMatches } from 'react-router-dom';

const SITE_NAME = 'DevAPI Studio';
/** The same text as the <title> in index.html, used where a page has no title of its own. */
const DEFAULT_TITLE = `${SITE_NAME} – Build, send and test HTTP API requests`;

/** A route sets its page name with `handle: { title: 'History' }`. */
export type RouteHandle = { title?: string };

/**
 * Keeps the browser tab title in step with the page, so each screen has its own name (WCAG 2.4.2,
 * "Page titled"), in the tab, in history and for screen readers. It reads the deepest matching
 * route that names itself. Wrap the route table in this layout route.
 */
export function RouteTitle() {
  const matches = useMatches();
  const title = [...matches]
    .reverse()
    .map((match) => (match.handle as RouteHandle | undefined)?.title)
    .find((value): value is string => typeof value === 'string');

  useEffect(() => {
    document.title = title ? `${title} – ${SITE_NAME}` : DEFAULT_TITLE;
  }, [title]);

  return <Outlet />;
}
