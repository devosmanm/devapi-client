import {
  ChangePasswordForm,
  DeleteAccountSection,
  ResendConfirmation,
  TwoStepSection,
  useSession,
  WorkspaceNameForm,
} from '../features/auth';
import { useTheme } from '../lib/useTheme';
import type { ThemePreference } from '../lib/theme';
import { useGuardedSignOut } from './useGuardedSignOut';

const SHORTCUTS = [
  { keys: 'Ctrl+K (Cmd+K on a Mac)', does: 'Search requests, folders and collections' },
  { keys: 'Ctrl+Enter (Cmd+Enter)', does: 'Send the request being edited' },
  { keys: 'Esc', does: 'Close search, menus and dialogs' },
  { keys: '← → Home End', does: 'Move between tabs' },
];

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Same as my device' },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

/** Account details with a password change, the workspace name (editable), and the keyboard shortcuts. */
export function SettingsPage() {
  const { data } = useSession();
  const signOut = useGuardedSignOut();
  const workspace = data?.workspaces[0];
  const theme = useTheme();

  return (
    <main className="flex-1 space-y-6 p-6 lg:p-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section aria-labelledby="account-heading" className="card max-w-2xl p-5">
        <h2 id="account-heading" className="text-base font-semibold">
          Account
        </h2>
        <dl className="mt-3 grid text-sm sm:grid-cols-[8rem_1fr] sm:gap-y-2">
          <dt className="text-fg-secondary">Email</dt>
          <dd className="mb-2 break-all font-medium sm:mb-0">{data?.user.email}</dd>
          <dt className="text-fg-secondary">Member since</dt>
          <dd>{data ? formatDate(data.user.createdAt) : ''}</dd>
        </dl>
        {data?.email?.enabled && (
          <div className="mt-3 text-sm">
            {data.user.emailVerified ? (
              <p>
                <span aria-hidden className="text-success">
                  ✓{' '}
                </span>
                Email address confirmed.
              </p>
            ) : (
              <div className="space-y-2">
                <p>Your email address is not confirmed yet.</p>
                <ResendConfirmation />
              </div>
            )}
          </div>
        )}
        <div className="mt-4">
          <button
            type="button"
            onClick={signOut.request}
            disabled={signOut.pending}
            className="btn btn-secondary"
          >
            Sign out of this device
          </button>
        </div>

        <h3 className="mt-6 border-t border-line pt-4 text-sm font-semibold">Password</h3>
        <ChangePasswordForm />
      </section>

      <TwoStepSection />

      <section aria-labelledby="appearance-heading" className="card max-w-2xl p-5">
        <h2 id="appearance-heading" className="text-base font-semibold">
          Appearance
        </h2>
        <fieldset className="mt-3">
          <legend className="field-label">Theme</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {THEMES.map(({ value, label }) => (
              <label key={value} className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="theme"
                  value={value}
                  checked={theme.preference === value}
                  onChange={() => theme.setPreference(value)}
                  className="size-4 accent-brand-600"
                />
                {label}
              </label>
            ))}
          </div>
          <p className="field-hint mt-2">Your choice is remembered in this browser.</p>
        </fieldset>
      </section>

      <section aria-labelledby="workspace-heading" className="card max-w-2xl p-5">
        <h2 id="workspace-heading" className="text-base font-semibold">
          Workspace
        </h2>
        {workspace ? (
          <>
            {/* The owner can rename it (the only role there is today); the server checks this too. */}
            <WorkspaceNameForm workspaceId={workspace.id} name={workspace.name} />
            <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
              <dt className="text-fg-secondary">Your role</dt>
              <dd>{workspace.role.charAt(0) + workspace.role.slice(1).toLowerCase()}</dd>
              <dt className="text-fg-secondary">Created</dt>
              <dd>{formatDate(workspace.createdAt)}</dd>
            </dl>
          </>
        ) : (
          <p className="mt-2 text-sm text-fg-secondary">No workspace information is available.</p>
        )}
      </section>

      <section aria-labelledby="shortcuts-heading" className="card max-w-2xl p-5">
        <h2 id="shortcuts-heading" className="text-base font-semibold">
          Keyboard shortcuts
        </h2>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Keyboard shortcuts</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Keys</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUTS.map((shortcut) => (
              <tr
                key={shortcut.keys}
                className="border-t border-line first:border-t-0 max-sm:flex max-sm:flex-col max-sm:items-start max-sm:gap-1 max-sm:py-2"
              >
                <td className="sm:w-1/2 sm:py-2 sm:pr-3">
                  <kbd className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-xs">
                    {shortcut.keys}
                  </kbd>
                </td>
                <td className="text-fg-secondary sm:py-2">{shortcut.does}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <DeleteAccountSection />
      {signOut.dialog}
    </main>
  );
}
