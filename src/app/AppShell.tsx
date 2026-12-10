import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  DashboardIcon,
  EnvironmentsIcon,
  HelpIcon,
  HistoryIcon,
  NEW_BUTTON_CLASS,
  PlusIcon,
  SettingsIcon,
  SidebarIcon,
} from '../components/icons';
import { Menu, MenuItem, MenuLink } from '../components/Menu';
import { ThemeToggle } from '../components/ThemeToggle';
import { EmailConfirmationBanner, useSession } from '../features/auth';
import {
  CommandPalette,
  ImportPostmanDialog,
  newRequestHref,
  Sidebar,
  type ImportSource,
} from '../features/collections';
import {
  ImportCurlDialog,
  RequestRowMenu,
  RequestTabsHost,
  RequestTabsProvider,
} from '../features/requests';
import { useMediaQuery } from '../lib/useMediaQuery';
import { ConnectionStatus } from './ConnectionStatus';
import { useGuardedSignOut } from './useGuardedSignOut';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', end: true, Icon: DashboardIcon },
  { to: '/environments', label: 'Environments', end: false, Icon: EnvironmentsIcon },
  { to: '/history', label: 'History', end: false, Icon: HistoryIcon },
  { to: '/settings', label: 'Settings', end: false, Icon: SettingsIcon },
  { to: '/help', label: 'Help', end: false, Icon: HelpIcon },
];

/**
 * The main areas, each with its own icon. The open page is coloured (icon, word and a bar on the
 * left). When `collapsed` only the icons show; the word stays as the link's accessible name and
 * as a tooltip.
 */
function MainNavigation({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <nav aria-label="Main" className={collapsed ? 'space-y-3' : 'space-y-0.5'}>
      {NAV.map(({ to, label, end, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          title={collapsed ? label : undefined}
          className={({ isActive }) =>
            `group flex items-center gap-2.5 rounded-md border-l-2 py-1.5 text-sm font-medium transition-colors ${
              collapsed ? 'justify-center px-0' : 'px-2'
            } ${
              isActive
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-transparent text-neutral-700 hover:bg-brand-50/70 hover:text-brand-700'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon
                className={`size-5 shrink-0 transition-colors ${
                  isActive ? 'text-brand-600' : 'text-fg-muted group-hover:text-brand-600'
                }`}
              />
              <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * The signed-in frame: a compact top bar (search, account), a collapsible sidebar, the page and a
 * status footer. On wide screens the sidebar sits beside the page and can be folded to a narrow
 * strip of icons; below 1024px it is a drawer over the page (closed, it is out of the way).
 */
export function AppShell() {
  return (
    <RequestTabsProvider>
      <AppFrame />
    </RequestTabsProvider>
  );
}

function AppFrame() {
  const { data } = useSession();
  const signOut = useGuardedSignOut();
  const wide = useMediaQuery('(min-width: 1024px)');
  const { pathname } = useLocation();
  // Each layout remembers its own choice, so resizing the window never loses it.
  const [wideOpen, setWideOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [importing, setImporting] = useState<ImportSource | null>(null);
  const navigate = useNavigate();
  // The folded strip can start a new collection: it opens the sidebar with the form showing.
  const [startCreating, setStartCreating] = useState<'collection' | null>(null);
  const open = wide ? wideOpen : drawerOpen;
  // Folded on a wide screen: a narrow strip of icons stays, instead of the sidebar disappearing.
  const strip = wide && !wideOpen;
  const email = data?.user.email ?? '';

  // Going to another page closes the drawer; Escape closes it too.
  useEffect(() => setDrawerOpen(false), [pathname]);
  useEffect(() => {
    if (wide || !drawerOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [wide, drawerOpen]);

  // Ctrl+K (Cmd+K on a Mac) opens search from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const toggle = () => (wide ? setWideOpen((value) => !value) : setDrawerOpen((value) => !value));

  return (
    <div className="flex h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-surface px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      >
        Skip to main content
      </a>
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls="app-sidebar"
            aria-label={open ? 'Hide sidebar' : 'Show sidebar'}
            className="btn btn-ghost btn-sm px-2"
          >
            <SidebarIcon className="size-5" open={open} />
          </button>
          <Link to="/dashboard" className="flex items-center gap-2 font-semibold text-brand-950">
            <span
              aria-hidden
              className="flex size-6 items-center justify-center rounded-md bg-brand-600 font-mono text-xs font-bold text-white"
            >
              D
            </span>
            <span className="hidden sm:inline">DevAPI Studio</span>
            <span className="sr-only sm:hidden">DevAPI Studio</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setSearching(true)}
          aria-label="Open search"
          aria-keyshortcuts="Control+K"
          className="input input-sm flex max-w-md flex-1 items-center justify-between gap-2 text-left text-fg-muted"
        >
          <span className="truncate">
            <span className="min-[480px]:hidden">Search…</span>
            <span className="hidden min-[480px]:inline">Search requests, collections…</span>
          </span>
          <kbd className="hidden shrink-0 rounded border border-line px-1.5 font-mono text-xs sm:inline">
            Ctrl+K
          </kbd>
        </button>

        <div className="flex min-w-0 items-center gap-2 text-sm">
          <ThemeToggle />
          <span className="hidden min-w-0 truncate text-fg-secondary lg:inline">{email}</span>
          <Menu
            label="Account menu"
            trigger={<span aria-hidden>{email.charAt(0).toUpperCase() || '?'}</span>}
            triggerClassName="flex size-8 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white hover:bg-brand-solid-hover"
          >
            <MenuLink to="/settings">Settings</MenuLink>
            <MenuItem onSelect={signOut.request}>Sign out</MenuItem>
          </Menu>
        </div>
      </header>

      <EmailConfirmationBanner />

      <div className="relative flex min-h-0 flex-1">
        {!wide && drawerOpen && (
          <button
            type="button"
            aria-label="Close sidebar"
            tabIndex={-1}
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 top-12 z-20 bg-black/30"
          />
        )}
        <aside
          id="app-sidebar"
          aria-label="Sidebar"
          hidden={!open && !wide}
          className={`flex shrink-0 flex-col border-r border-line bg-surface ${
            // The strip lets the New menu open over the page; the open sidebar clips its own list.
            strip ? 'z-20 w-14 overflow-visible' : 'w-56 overflow-hidden'
          } ${wide ? 'relative' : 'fixed inset-y-0 left-0 top-12 z-30 shadow-md'}`}
        >
          {strip ? (
            <div className="flex flex-col items-center gap-4 px-2 py-3">
              <Menu
                label="New"
                title="New collection or request"
                align="left"
                trigger={<PlusIcon className="size-3.5" />}
                triggerClassName={NEW_BUTTON_CLASS}
              >
                <MenuItem
                  onSelect={() => {
                    setStartCreating('collection');
                    setWideOpen(true);
                  }}
                >
                  New collection
                </MenuItem>
                <MenuItem onSelect={() => void navigate(newRequestHref(null))}>
                  New request
                </MenuItem>
                <MenuItem onSelect={() => setImporting('curl')}>Import from cURL…</MenuItem>
                <MenuItem onSelect={() => setImporting('postman')}>Import from Postman…</MenuItem>
              </Menu>
              <div className="w-full">
                <MainNavigation collapsed />
              </div>
            </div>
          ) : (
            <Sidebar
              title={data?.workspaces[0]?.name ?? 'Workspace'}
              navigation={<MainNavigation />}
              requestActions={(request) => <RequestRowMenu request={request} />}
              startCreating={startCreating}
              onStartedCreating={() => setStartCreating(null)}
              onImport={setImporting}
            />
          )}
        </aside>
        <div
          id="main-content"
          tabIndex={-1}
          // "relative" keeps screen-reader-only text (position: absolute) inside this scrolling area. Without it
          // such text is placed against the whole document and makes the page scroll past the footer.
          className="relative flex min-w-0 flex-1 flex-col overflow-y-auto focus:outline-none"
        >
          <RequestTabsHost />
          <Outlet />
        </div>
      </div>

      {/* Connection status only (docs/design.md section 25). Shortcuts are shown where they apply:
          Ctrl+K in the search box, Ctrl+Enter on the Send button. */}
      <footer className="flex h-8 shrink-0 items-center gap-3 border-t border-line bg-surface px-3 text-xs">
        <ConnectionStatus />
      </footer>

      {searching && <CommandPalette onClose={() => setSearching(false)} />}
      {importing === 'curl' && <ImportCurlDialog onClose={() => setImporting(null)} />}
      {importing === 'postman' && <ImportPostmanDialog onClose={() => setImporting(null)} />}
      {signOut.dialog}
    </div>
  );
}
