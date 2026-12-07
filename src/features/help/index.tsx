import type { RouteObject } from 'react-router-dom';
import { HelpIndexRedirect, HelpTopicPage } from './pages/HelpPages';

/** Built-in help for people using the app, and the small "?" that opens a topic in place. */
export { HelpTip } from './components/HelpTip';

export const helpRoutes: RouteObject[] = [
  { path: 'help', element: <HelpIndexRedirect /> },
  { path: 'help/:topicId', element: <HelpTopicPage /> },
];
