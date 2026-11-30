import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { appRoutes } from './app/App';
import { AppProviders } from './app/providers';
import { initTheme } from './lib/theme';
import './styles/index.css';

initTheme();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

const router = createBrowserRouter(appRoutes);

createRoot(container).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);
