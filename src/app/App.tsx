import type { RouteObject } from 'react-router-dom';
import { accountRoutes, AuthForm, RedirectIfSignedIn, RequireAuth } from '../features/auth';
import { CollectionPage, FolderPage } from '../features/collections';
import { EnvironmentEditorPage, EnvironmentsPage } from '../features/environments';
import { HistoryPage } from '../features/history';
import { NewRequestRoute } from '../features/requests';
import { runnerRoutes } from '../features/runner';
import { AppShell } from './AppShell';
import { DashboardPage } from './DashboardPage';
import { NotFoundPage } from './NotFoundPage';
import { SettingsPage } from './SettingsPage';
import { helpRoutes } from '../features/help';
import { LandingPage } from '../features/landing';

/**
 * Route table. It is plain data so the real app (browser router) and the tests (in-memory
 * router) share it. A "data router" is required for the unsaved-changes navigation prompt.
 */
export const appRoutes: RouteObject[] = [
  { path: '/', element: <LandingPage /> },
  { path: '/landing', element: <LandingPage /> },
  {
    element: <RedirectIfSignedIn />,
    children: [
      { path: '/login', element: <AuthForm mode="login" /> },
      { path: '/register', element: <AuthForm mode="register" /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: 'dashboard', element: <DashboardPage /> },
          { path: 'collections/:collectionId', element: <CollectionPage /> },
          { path: 'folders/:folderId', element: <FolderPage /> },
          // Request tabs are shown by the editor area in the app shell, which reads the address.
          { path: 'requests/new', element: <NewRequestRoute /> },
          { path: 'requests/draft/:tabKey', element: null },
          { path: 'requests/:requestId', element: null },
          { path: 'history', element: <HistoryPage /> },
          { path: 'settings', element: <SettingsPage /> },
          ...runnerRoutes,
          ...helpRoutes,
          { path: 'environments', element: <EnvironmentsPage /> },
          { path: 'environments/:environmentId', element: <EnvironmentEditorPage /> },
        ],
      },
    ],
  },
  // Reached from emailed links, signed in or not.
  ...accountRoutes,
  { path: '*', element: <NotFoundPage /> },
];
