import { DemoNotice } from './DemoNotice';
import { RouteTitle } from './RouteTitle';

/** Wraps every page: sets the tab title (RouteTitle shows the page) and offers the demo notice. */
export function RootLayout() {
  return (
    <>
      <RouteTitle />
      <DemoNotice />
    </>
  );
}
