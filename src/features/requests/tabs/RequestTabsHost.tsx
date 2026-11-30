import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IdScope } from '../../../components/id-scope';
import { ModalDialog } from '../../../components/ModalDialog';
import { nextTab } from '../../../components/tab-keys';
import { DraftRequestTab } from './DraftRequestTab';
import { useRequestTabs } from './RequestTabsContext';
import { SavedRequestTab } from './SavedRequestTab';
import { MAX_TABS, tabHref } from './tabs-state';
import { MethodBadge } from '../../../components/MethodBadge';

/** The strip of open tabs. Arrow keys, Home and End move between tabs; each has a close button. */
function TabStrip() {
  const { tabs, activeKey, meta, newDraft, requestClose } = useRequestTabs();
  const navigate = useNavigate();
  const full = tabs.length >= MAX_TABS;
  const keys = tabs.map((tab) => tab.key);

  return (
    <div className="sticky top-0 z-10 flex items-stretch gap-1 overflow-x-auto border-b border-line bg-surface px-3">
      <div
        role="tablist"
        aria-label="Open requests"
        className="flex gap-1"
        onKeyDown={(event) => {
          const current = activeKey ?? keys[0];
          if (!current) return;
          const next = nextTab(event.key, keys, current);
          const tab = tabs.find((item) => item.key === next);
          if (!tab) return;
          event.preventDefault();
          void navigate(tabHref(tab));
          document.getElementById(`strip-tab-${tab.key}`)?.focus();
        }}
      >
        {tabs.map((tab) => {
          const info = meta[tab.key];
          const title = info?.title ?? 'Loading…';
          const active = tab.key === activeKey;
          return (
            <div
              key={tab.key}
              className={`group flex max-w-56 items-center rounded-b-md border-t-2 ${
                active
                  ? 'border-brand-600 bg-surface-subtle'
                  : 'border-transparent hover:bg-brand-50'
              }`}
            >
              <button
                type="button"
                role="tab"
                id={`strip-tab-${tab.key}`}
                aria-selected={active}
                aria-controls={`tab-panel-${tab.key}`}
                tabIndex={active || (activeKey === null && tab.key === keys[0]) ? 0 : -1}
                onClick={() => void navigate(tabHref(tab))}
                className={`flex min-w-0 items-center gap-2 px-3 py-2 text-sm transition-colors ${
                  active
                    ? 'font-medium text-brand-700'
                    : 'font-medium text-neutral-700 group-hover:text-brand-700'
                }`}
              >
                {info?.method && <MethodBadge method={info.method} className="min-w-0 text-xs" />}
                <span className="truncate">{title}</span>
                {info?.dirty && (
                  <>
                    <span aria-hidden className="text-warning">
                      ●
                    </span>
                    <span className="sr-only">has unsaved edits</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => requestClose(tab.key)}
                aria-label={`Close ${title}`}
                className="mr-1 rounded px-1.5 py-0.5 text-fg-muted hover:bg-brand-100 hover:text-brand-700"
              >
                <span aria-hidden>×</span>
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => newDraft()}
        disabled={full}
        aria-label="New request tab"
        title={full ? `${MAX_TABS} tabs are open. Close one first.` : 'New request tab'}
        className="btn btn-ghost btn-sm my-1 self-center px-2 hover:bg-brand-50 hover:text-brand-700"
      >
        <span aria-hidden>+</span>
      </button>
    </div>
  );
}

/** Asks what to do with a tab that has unsaved changes when it is being closed. */
function CloseDialog() {
  const { closing, meta, cancelClosing, discardClosing, saveClosing } = useRequestTabs();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!closing) return null;
  const title = meta[closing]?.title ?? 'this request';

  async function save() {
    setSaving(true);
    setProblem(null);
    const outcome = await saveClosing();
    setSaving(false);
    if (!outcome.ok) setProblem(outcome.message);
  }

  return (
    <ModalDialog
      label="Unsaved changes"
      onDismiss={() => {
        setProblem(null);
        cancelClosing();
      }}
    >
      <p className="font-medium">Save changes to “{title}” before closing?</p>
      <p className="mt-1 text-sm text-fg-secondary">
        If you discard them, the changes in this tab are lost.
      </p>
      {problem && (
        <p role="alert" className="notice notice-danger mt-3 text-sm">
          {problem}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setProblem(null);
            cancelClosing();
          }}
          className="btn btn-secondary"
        >
          Cancel
        </button>
        <button type="button" onClick={discardClosing} className="btn btn-secondary">
          Discard
        </button>
        <button
          type="button"
          data-autofocus
          disabled={saving}
          onClick={() => void save()}
          className="btn btn-primary"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </ModalDialog>
  );
}

/**
 * The editor area for requests: the strip of tabs and every open tab's editor. All editors stay
 * mounted so edits and responses survive switching tabs; only the active one is visible. The area
 * is hidden (not unmounted) on other pages, so coming back finds everything as it was left.
 */
export function RequestTabsHost() {
  const { tabs, activeKey, onRequestRoute, limitMessage } = useRequestTabs();

  return (
    <div hidden={!onRequestRoute} className="flex min-h-0 flex-1 flex-col">
      {tabs.length > 0 && <TabStrip />}
      {limitMessage && (
        <p role="alert" className="notice notice-warning m-4 text-sm">
          {limitMessage}
        </p>
      )}
      {tabs.map((tab) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={`tab-panel-${tab.key}`}
          aria-labelledby={`strip-tab-${tab.key}`}
          hidden={tab.key !== activeKey}
          className="flex min-h-0 flex-1 flex-col"
        >
          <IdScope scope={tab.key}>
            {tab.requestId ? <SavedRequestTab tab={tab} /> : <DraftRequestTab tab={tab} />}
          </IdScope>
        </div>
      ))}
      <CloseDialog />
    </div>
  );
}
