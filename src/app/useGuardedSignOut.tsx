import { useState, type ReactNode } from 'react';
import { ModalDialog } from '../components/ModalDialog';
import { useSignOut } from '../features/auth';
import { useRequestTabs } from '../features/requests';

/**
 * Signing out, but never silently: if any request tab has unsaved changes, ask first. Render the
 * returned `dialog` somewhere in the page.
 */
export function useGuardedSignOut(): { request: () => void; pending: boolean; dialog: ReactNode } {
  const signOut = useSignOut();
  const { dirtyCount } = useRequestTabs();
  const [asking, setAsking] = useState(false);

  const dialog = asking ? (
    <ModalDialog label="Unsaved changes" onDismiss={() => setAsking(false)}>
      <p className="font-medium">
        {dirtyCount === 1
          ? 'One request tab has unsaved changes.'
          : `${dirtyCount} request tabs have unsaved changes.`}
      </p>
      <p className="mt-1 text-sm text-fg-secondary">
        Signing out discards them. Stay signed in to save them first.
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            signOut.mutate();
          }}
          className="btn btn-secondary"
        >
          Sign out and discard
        </button>
        <button
          type="button"
          data-autofocus
          onClick={() => setAsking(false)}
          className="btn btn-primary"
        >
          Stay signed in
        </button>
      </div>
    </ModalDialog>
  ) : null;

  return {
    request: () => (dirtyCount > 0 ? setAsking(true) : signOut.mutate()),
    pending: signOut.isPending,
    dialog,
  };
}
