import type { RouteObject } from 'react-router-dom';
import { DocumentationPage, DocumentationProjectPage } from './pages/DocumentationPages';
import { ReferencePage } from './viewer/ReferencePage';

export { DocumentationPage, DocumentationProjectPage, ReferencePage };

/**
 * Routes for the signed-in area. Add `...documentationRoutes` next to the other routes inside the
 * app shell, and a link to "/documentation" in the navigation.
 */
export const documentationRoutes: RouteObject[] = [
  { path: 'documentation', element: <DocumentationPage /> },
  { path: 'documentation/:projectId', element: <DocumentationProjectPage /> },
  { path: 'documentation/:projectId/reference', element: <ReferencePage /> },
];
