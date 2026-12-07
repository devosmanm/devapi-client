import type { RouteObject } from 'react-router-dom';
import { RunCollectionPage, RunFolderPage } from './pages/RunPage';

/** Running every request of a collection or folder, one after another. */
export const runnerRoutes: RouteObject[] = [
  { path: 'collections/:collectionId/run', element: <RunCollectionPage /> },
  { path: 'folders/:folderId/run', element: <RunFolderPage /> },
];
