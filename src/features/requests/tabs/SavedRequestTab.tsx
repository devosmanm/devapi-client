import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, MenuItem } from '../../../components/Menu';
import { LoadError } from '../../../components/LoadError';
import { ApiError } from '../../../lib/api-client';
import { MoveDialog, useCollectionTree } from '../../collections';
import { AssertionsPanel } from '../../assertions';
import { useActiveEnvironment } from '../../environments';
import { ResponsePanel, useSendRequest } from '../../execution';
import { RequestForm, type FormControl, type TabId } from '../components/RequestForm';
import { useRequestCrumbs } from '../hooks/useRequestCrumbs';
import { useRequest, useRequestActions } from '../hooks/useRequests';
import { stableJson } from '../stable-json';
import type { RequestFormValues } from '../types';
import { useRequestTabs, type SaveHandler } from './RequestTabsContext';
import type { Tab } from './tabs-state';

/**
 * The editor of one saved request, living in its tab. It stays mounted while another tab is shown,
 * so its edits, its selected configuration tab and its last response are still there when the user
 * comes back. None of that is written to browser storage.
 */
export function SavedRequestTab({ tab }: { tab: Tab }) {
  const requestId = tab.requestId as string;
  const navigate = useNavigate();
  const { setMeta, register, closeRequest, keepAsDraft, requestClose } = useRequestTabs();
  const { data, isPending, error, refetch } = useRequest(requestId);
  const { update, remove, duplicate, move } = useRequestActions();
  const { data: tree } = useCollectionTree();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [moving, setMoving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const sender = useSendRequest();
  const environment = useActiveEnvironment();
  const control = useRef<FormControl | null>(null);
  // The form is rebuilt after each save; this keeps the user on the configuration tab they were on.
  const configTab = useRef<TabId>('params');
  const crumbs = useRequestCrumbs(
    data?.collectionId ?? null,
    data?.folderId ?? null,
    data?.name ?? '',
  );

  // What the tab strip shows.
  useEffect(() => {
    setMeta(tab.key, { title: data?.name ?? 'Loading…', method: data?.method ?? null, dirty });
  }, [setMeta, tab.key, data?.name, data?.method, dirty]);
  useEffect(() => () => setMeta(tab.key, null), [setMeta, tab.key]);

  // "Save" in the question asked when closing a tab with unsaved changes.
  const saveNow = useRef<SaveHandler>(async () => ({ ok: true }));
  saveNow.current = async () => {
    const snapshot = control.current?.snapshot();
    if (!snapshot || Object.keys(snapshot.changes).length === 0) return { ok: true };
    if (!snapshot.valid)
      return { ok: false, message: 'Fix the problems shown in this request first.' };
    try {
      await update.mutateAsync({ id: requestId, changes: snapshot.changes });
      return { ok: true };
    } catch (failure) {
      return {
        ok: false,
        message:
          failure instanceof ApiError ? failure.message : 'Could not reach the server. Try again.',
      };
    }
  };
  useEffect(() => {
    register(tab.key, () => saveNow.current());
    return () => register(tab.key, null);
  }, [register, tab.key]);

  if (isPending) {
    return (
      <main className="flex-1 p-6 lg:p-8">
        <p role="status" className="text-fg-secondary">
          Loading request…
        </p>
      </main>
    );
  }

  const deleted = error instanceof ApiError && error.status === 404;

  // Nothing to show: the request could not be loaded at all.
  if (error && !data) {
    return (
      <main className="flex-1 space-y-3 p-6 lg:p-8">
        {deleted ? (
          <div role="alert" className="notice notice-danger">
            <p>This request no longer exists.</p>
            <button
              type="button"
              className="link mt-2 font-medium"
              onClick={() => requestClose(tab.key)}
            >
              Close this tab
            </button>
          </div>
        ) : (
          <LoadError error={error} what="this request" onRetry={() => void refetch()} />
        )}
      </main>
    );
  }
  if (!data) return null;

  const saved: RequestFormValues = {
    name: data.name,
    method: data.method,
    urlTemplate: data.urlTemplate,
    description: data.description ?? '',
    config: data.config,
  };
  const mutationError = update.error ?? duplicate.error ?? remove.error;

  return (
    <main className="flex-1 space-y-6 p-6 lg:p-8">
      {deleted && (
        <div role="alert" className="notice notice-warning">
          <p className="font-medium">This request was deleted elsewhere.</p>
          <p className="text-sm">
            What is in this tab has not been lost. Keep it as a new unsaved request, or close the
            tab.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                keepAsDraft(
                  tab.key,
                  { collectionId: data.collectionId, folderId: data.folderId },
                  control.current?.snapshot().values ?? saved,
                )
              }
            >
              Keep as a new request
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => closeRequest(requestId)}
            >
              Close tab
            </button>
          </div>
        </div>
      )}
      <RequestForm
        // Remounting whenever the saved CONTENT changes resets the form to what the server holds.
        // Where the request lives (moved, reordered) is not part of the key, so moving it never
        // throws away edits that have not been saved.
        key={`${data.id}:${stableJson(saved)}`}
        mode="edit"
        breadcrumbs={crumbs}
        initial={saved}
        saving={update.isPending}
        error={mutationError}
        environment={environment}
        testsPanel={({ dirty: formDirty }) => (
          <AssertionsPanel
            requestId={data.id}
            environmentId={environment.id ?? undefined}
            requestHasUnsavedChanges={formDirty}
          />
        )}
        controlRef={control}
        initialTab={configTab.current}
        onTabChange={(next) => {
          configTab.current = next;
        }}
        onDirtyChange={setDirty}
        send={{
          sending: sender.isSending,
          onCancel: sender.cancel,
          // The saved request's id lets the server fill in stored credentials shown as masked.
          onSend: (values) =>
            sender.send({
              values,
              requestId: data.id,
              ...(environment.id ? { environmentId: environment.id } : {}),
            }),
        }}
        onSave={(_values, changes) => update.mutate({ id: data.id, changes })}
        actions={
          confirmingDelete ? (
            <span
              role="group"
              aria-label="Confirm deleting this request"
              className="flex items-center gap-2 text-sm"
            >
              Delete this request?
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(data.id, {
                    // Deleted on purpose: its tab goes with it, edits included.
                    onSuccess: () => closeRequest(data.id),
                  })
                }
                className="btn btn-danger btn-sm"
              >
                Confirm delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
            </span>
          ) : (
            <Menu
              label="More actions"
              trigger={<span aria-hidden>⋯</span>}
              triggerClassName="btn btn-secondary px-3"
            >
              <MenuItem
                onSelect={() => {
                  if (duplicate.isPending) return;
                  duplicate.mutate(data.id, {
                    onSuccess: (copy) => void navigate(`/requests/${copy.id}`),
                  });
                }}
              >
                Duplicate
              </MenuItem>
              <MenuItem onSelect={() => setMoving(true)}>Move…</MenuItem>
              <MenuItem danger onSelect={() => setConfirmingDelete(true)}>
                Delete
              </MenuItem>
            </Menu>
          )
        }
      />
      {moving && tree && (
        <MoveDialog
          kind="request"
          name={data.name}
          tree={tree}
          current={{ collectionId: data.collectionId, folderId: data.folderId }}
          pending={move.isPending}
          error={move.error}
          onClose={() => setMoving(false)}
          onConfirm={(place) =>
            move.mutate({ id: data.id, ...place }, { onSuccess: () => setMoving(false) })
          }
        />
      )}
      <ResponsePanel
        sending={sender.isSending}
        error={sender.error}
        result={sender.result}
        onCancel={sender.cancel}
      />
    </main>
  );
}
