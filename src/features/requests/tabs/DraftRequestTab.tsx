import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MoveDialog, useCollectionTree, type Place } from '../../collections';
import { useActiveEnvironment } from '../../environments';
import { ResponsePanel, useSendRequest } from '../../execution';
import { ApiError } from '../../../lib/api-client';
import { RequestForm, type FormControl } from '../components/RequestForm';
import { useRequestCrumbs } from '../hooks/useRequestCrumbs';
import { useRequestActions } from '../hooks/useRequests';
import { EMPTY_CONFIG, type RequestFormValues } from '../types';
import { useRequestTabs, type SaveHandler } from './RequestTabsContext';
import type { Tab } from './tabs-state';

const BLANK: RequestFormValues = {
  name: '',
  method: 'GET',
  urlTemplate: '',
  description: '',
  config: EMPTY_CONFIG,
};

/**
 * An unsaved request. It exists only in this tab's memory until the user saves it. If the tab
 * was opened from a collection or folder it is created there; otherwise Save asks where.
 */
export function DraftRequestTab({ tab }: { tab: Tab }) {
  const navigate = useNavigate();
  const { activeKey, setMeta, register, attach, getSeed } = useRequestTabs();
  const { create } = useRequestActions();
  const { data: tree } = useCollectionTree();
  // A request that was deleted elsewhere and kept: its content is the starting point.
  const [seed] = useState(() => getSeed(tab.key));
  const [values, setValues] = useState<RequestFormValues>(seed ?? BLANK);
  const [dirty, setDirty] = useState(false);
  const [choosing, setChoosing] = useState<RequestFormValues | null>(null);
  const sender = useSendRequest();
  const environment = useActiveEnvironment();
  const control = useRef<FormControl | null>(null);
  const crumbs = useRequestCrumbs(
    tab.target?.collectionId ?? null,
    tab.target?.folderId ?? null,
    'New request',
  );

  useEffect(() => {
    setMeta(tab.key, { title: values.name.trim() || 'New request', method: values.method, dirty });
  }, [setMeta, tab.key, values.name, values.method, dirty]);
  useEffect(() => () => setMeta(tab.key, null), [setMeta, tab.key]);

  // Becomes a saved request in the same tab; the address follows only if this tab is showing.
  function created(id: string) {
    attach(tab.key, id);
    if (activeKey === tab.key) void navigate(`/requests/${id}`, { replace: true });
  }

  function createAt(place: Place, vals: RequestFormValues) {
    create.mutate(
      { target: place, values: vals },
      {
        onSuccess: (saved) => {
          setChoosing(null);
          created(saved.id);
        },
      },
    );
  }

  const saveNow = useRef<SaveHandler>(async () => ({ ok: true }));
  saveNow.current = async () => {
    const snapshot = control.current?.snapshot();
    if (!snapshot) return { ok: true };
    if (!tab.target) {
      return {
        ok: false,
        message: 'Choose where to save this request first: use Save in the tab, then close it.',
      };
    }
    if (!snapshot.valid)
      return { ok: false, message: 'Fix the problems shown in this request first.' };
    try {
      const saved = await create.mutateAsync({ target: tab.target, values: snapshot.values });
      attach(tab.key, saved.id);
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

  return (
    <main className="flex-1 space-y-6 p-6 lg:p-8">
      <RequestForm
        mode="create"
        breadcrumbs={crumbs}
        initial={BLANK}
        {...(seed ? { startWith: seed } : {})}
        saving={create.isPending}
        error={create.error}
        environment={environment}
        controlRef={control}
        onDirtyChange={setDirty}
        onValuesChange={setValues}
        send={{
          sending: sender.isSending,
          onCancel: sender.cancel,
          // Not saved yet, so there is no stored request to match credentials against.
          onSend: (vals) =>
            sender.send({
              values: vals,
              ...(environment.id ? { environmentId: environment.id } : {}),
            }),
        }}
        onSave={(vals) => {
          if (tab.target) createAt(tab.target, vals);
          else setChoosing(vals);
        }}
      />

      {choosing &&
        tree &&
        (tree.length === 0 ? (
          <div role="alert" className="notice notice-warning">
            <p>You have no collections yet. Create a collection first, then save this request.</p>
            <button type="button" className="link mt-1" onClick={() => setChoosing(null)}>
              Dismiss
            </button>
          </div>
        ) : (
          <MoveDialog
            kind="request"
            name={choosing.name.trim() || 'New request'}
            tree={tree}
            current={{ collectionId: tree[0]?.id ?? '', folderId: null }}
            purpose="save"
            pending={create.isPending}
            error={create.error}
            onClose={() => setChoosing(null)}
            onConfirm={(place) => createAt(place, choosing)}
          />
        ))}

      <ResponsePanel
        sending={sender.isSending}
        error={sender.error}
        result={sender.result}
        onCancel={sender.cancel}
      />
    </main>
  );
}
