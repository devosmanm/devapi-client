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
import { WelcomePage } from '../features/welcome';
import { RootLayout } from './RootLayout';

/**
 * Route table. It is plain data so the real app (browser router) and the tests (in-memory
 * router) share it. A "data router" is required for the unsaved-changes navigation prompt.
 */
export const appRoutes: RouteObject[] = [
  {
    // Sets the browser tab title from each route's `handle.title` and shows the demo notice.
    element: <RootLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      // The light welcome page, kept for comparison. It is not linked from anywhere.
      { path: '/welcome', element: <WelcomePage /> },
      { path: '/landing', element: <LandingPage /> },
      {
        element: <RedirectIfSignedIn />,
        children: [
          { path: '/login', element: <AuthForm mode="login" />, handle: { title: 'Sign in' } },
          {
            path: '/register',
            element: <AuthForm mode="register" />,
            handle: { title: 'Create an account' },
          },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: 'dashboard', element: <DashboardPage />, handle: { title: 'Dashboard' } },
              {
                path: 'collections/:collectionId',
                element: <CollectionPage />,
                handle: { title: 'Collection' },
              },
              {
                path: 'folders/:folderId',
                element: <FolderPage />,
                handle: { title: 'Folder' },
              },
              // Request tabs are shown by the editor area in the app shell, which reads the address.
              {
                path: 'requests/new',
                element: <NewRequestRoute />,
                handle: { title: 'New request' },
              },
              { path: 'requests/draft/:tabKey', element: null, handle: { title: 'Request' } },
              { path: 'requests/:requestId', element: null, handle: { title: 'Request' } },
              { path: 'history', element: <HistoryPage />, handle: { title: 'History' } },
              { path: 'settings', element: <SettingsPage />, handle: { title: 'Settings' } },
              ...runnerRoutes,
              ...helpRoutes,
              {
                path: 'environments',
                element: <EnvironmentsPage />,
                handle: { title: 'Environments' },
              },
              {
                path: 'environments/:environmentId',
                element: <EnvironmentEditorPage />,
                handle: { title: 'Environment' },
              },
            ],
          },
        ],
      },
      // Reached from emailed links, signed in or not.
      ...accountRoutes,
      { path: '*', element: <NotFoundPage />, handle: { title: 'Page not found' } },
    ],
  },
];
