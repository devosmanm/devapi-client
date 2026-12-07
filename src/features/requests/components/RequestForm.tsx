import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Breadcrumbs, type Crumb } from '../../../components/Breadcrumbs';
import { useScopedId } from '../../../components/id-scope';
import { nextTab } from '../../../components/tab-keys';
import { ApiError } from '../../../lib/api-client';
import {
  EnvironmentCard,
  EnvironmentSelector,
  placeholdersIn,
  resolveForDisplay,
  type ActiveEnvironment,
} from '../../environments';
import { HTTP_METHODS, type HttpMethod } from '../../collections';
import { DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS, MIN_TIMEOUT_MS } from '../limits';
import { stableJson } from '../stable-json';
import type { ExtractRow, RequestAuth, RequestConfig, RequestFormValues } from '../types';
import { validateRequestValues, type Issues } from '../validation';
import { hasAuthorizationHeader } from '../auth-helper';
import { AuthEditor } from './AuthEditor';
import { BodyEditor } from './BodyEditor';
import { ExtractEditor } from './ExtractEditor';
import { KeyValueEditor } from './KeyValueEditor';
import { HelpTip } from '../../help';

export type TabId = 'params' | 'headers' | 'auth' | 'body' | 'extract' | 'settings' | 'tests';

/** What a tab needs from the form when it is saved from outside (the close dialog). */
export type FormControl = {
  snapshot: () => {
    values: RequestFormValues;
    changes: Partial<RequestFormValues>;
    /** False while the form shows a problem that blocks saving. */
    valid: boolean;
  };
};

type Props = {
  /** The saved version. "Unsaved changes" means the form differs from this. */
  initial: RequestFormValues;
  /** What the form starts with, when that is not the saved version (a draft kept after deletion). */
  startWith?: RequestFormValues;
  mode: 'create' | 'edit';
  saving: boolean;
  error: unknown;
  onSave: (values: RequestFormValues, changes: Partial<RequestFormValues>) => void;
  actions?: ReactNode;
  /** Where this request lives (collection, folders), shown above the title. */
  breadcrumbs?: Crumb[] | undefined;
  /** The environment whose variables fill {{placeholders}} (see the environments feature). */
  environment: ActiveEnvironment;
  /**
   * The "Tests" tab (assertions of a saved request). Only a saved request has one, so a draft
   * passes nothing and shows no such tab. `dirty` says the form has unsaved edits.
   */
  testsPanel?: (info: { dirty: boolean }) => ReactNode;
  /** Sending is optional: the editor shows a Send button only when the page supplies this. */
  send?: {
    onSend: (values: RequestFormValues) => void;
    onCancel: () => void;
    sending: boolean;
  };
  /** Told whenever the form gains or loses unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Told whenever the values change (a draft shows its name in its tab). */
  onValuesChange?: (values: RequestFormValues) => void;
  controlRef?: MutableRefObject<FormControl | null>;
  /** The configuration tab to show first. A saved request is rebuilt after every save, so its tab remembers this. */
  initialTab?: TabId;
  onTabChange?: (tab: TabId) => void;
};

/** Only the fields that differ from the saved version, so unrelated settings are never overwritten. */
function diff(initial: RequestFormValues, current: RequestFormValues): Partial<RequestFormValues> {
  const changes: Partial<RequestFormValues> = {};
  if (current.name !== initial.name) changes.name = current.name;
  if (current.method !== initial.method) changes.method = current.method;
  if (current.urlTemplate !== initial.urlTemplate) changes.urlTemplate = current.urlTemplate;
  if (current.description !== initial.description) changes.description = current.description;
  if (stableJson(current.config) !== stableJson(initial.config)) changes.config = current.config;
  return changes;
}

/** The help topic that explains each tab. */
const TAB_HELP: Record<TabId, string> = {
  params: 'params',
  headers: 'headers',
  auth: 'auth',
  body: 'body',
  extract: 'save-values',
  settings: 'request-settings',
  tests: 'tests',
};

/** Rows that are really in use: an empty placeholder row, or a switched-off one, is not counted. */
const countUsed = (rows: { key: string; enabled: boolean }[]) =>
  rows.filter((row) => row.enabled && row.key.trim() !== '').length;

const countProblems = (issues: Issues, prefix: string) =>
  [...Object.keys(issues.errors), ...Object.keys(issues.warnings)].filter((key) =>
    key.startsWith(prefix),
  ).length;

export function RequestForm({
  initial,
  mode,
  saving,
  error,
  onSave,
  actions,
  breadcrumbs,
  environment,
  testsPanel,
  send,
  startWith,
  onDirtyChange,
  onValuesChange,
  controlRef,
  initialTab,
  onTabChange,
}: Props) {
  const sid = useScopedId();
  const [values, setValues] = useState(startWith ?? initial);
  const [tab, setTabState] = useState<TabId>(initialTab ?? 'params');
  const setTab = (next: TabId) => {
    setTabState(next);
    onTabChange?.(next);
  };
  // The values as they were when Save was last clicked: server messages apply only to those.
  const [submitted, setSubmitted] = useState<string | null>(null);

  const changes = diff(initial, values);
  const dirty = Object.keys(changes).length > 0;
  const clientIssues = useMemo(() => validateRequestValues(values), [values]);

  // Messages from the server show only until the user edits something again.
  const serverErrors: Record<string, string> =
    error instanceof ApiError && submitted === stableJson(values)
      ? Object.fromEntries((error.details ?? []).map((d) => [d.field, d.message]))
      : {};
  const issues: Issues = {
    errors: { ...serverErrors, ...clientIssues.errors },
    warnings: clientIssues.warnings,
  };
  const errorCount = Object.keys(issues.errors).length;

  // Variables: which {{names}} the request uses, and what the chosen environment makes of them.
  const urlResolution = resolveForDisplay(values.urlTemplate, environment.current);
  const usedNames = useMemo(() => {
    const { config } = values;
    const texts = [
      values.urlTemplate,
      ...config.headers.filter((r) => r.enabled).map((r) => r.value),
      ...config.queryParams.filter((r) => r.enabled).flatMap((r) => [r.key, r.value]),
      config.body.type === 'json' || config.body.type === 'text'
        ? config.body.content
        : config.body.type === 'form'
          ? config.body.fields.filter((r) => r.enabled).flatMap((r) => [r.key, r.value])
          : [],
    ].flat();
    return [...new Set(texts.flatMap((text) => placeholdersIn(text)))];
  }, [values]);
  const definedNames = new Set(environment.current?.variables.map((variable) => variable.key));
  const undefinedNames = environment.current
    ? usedNames.filter((name) => !definedNames.has(name))
    : usedNames;
  const placeholderNote =
    usedNames.length === 0
      ? null
      : environment.id === null
        ? `Uses variables (${usedNames.join(', ')}). Choose an environment to fill them in.`
        : environment.current && undefinedNames.length > 0
          ? `Not defined in "${environment.current.name}": ${undefinedNames.join(', ')}.`
          : null;

  const generalError =
    error instanceof ApiError
      ? error.details?.length
        ? null
        : error.message
      : error
        ? 'Could not reach the server. Your changes are still here; try again.'
        : null;

  // The tab strip needs to know about unsaved changes (it shows a dot and asks before closing).
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  useEffect(() => {
    onValuesChange?.(values);
  }, [values, onValuesChange]);

  // Lets a tab save these edits from outside the form (the "Save" choice when closing a tab).
  useImperativeHandle(
    controlRef,
    () => ({ snapshot: () => ({ values, changes, valid: errorCount === 0 }) }),
    [values, changes, errorCount],
  );

  const set = <K extends keyof RequestFormValues>(key: K, value: RequestFormValues[K]) =>
    setValues((previous) => ({ ...previous, [key]: value }));
  const setConfig = (patch: Partial<RequestConfig>) =>
    setValues((previous) => ({ ...previous, config: { ...previous.config, ...patch } }));

  /** Sets the auth setting, or removes it (an absent setting means none). */
  function setAuth(auth: RequestAuth | undefined) {
    setValues((previous) => {
      const rest = { ...previous.config };
      delete rest.auth; // the old setting is dropped, whatever the new one is
      return { ...previous, config: auth ? { ...rest, auth } : rest };
    });
  }

  /** Sets the rows that save response values, or removes them all (no rows means none). */
  function setExtract(rows: ExtractRow[]) {
    setValues((previous) => {
      const config: RequestConfig = { ...previous.config };
      if (rows.length === 0) delete config.extract;
      else config.extract = rows;
      return { ...previous, config };
    });
  }

  function changeTimeout(text: string) {
    setValues((previous) => {
      const config: RequestConfig = { ...previous.config };
      // Empty means "use the default", so the key is removed rather than set to a value.
      if (text === '') delete config.timeoutMs;
      else config.timeoutMs = Number(text);
      return { ...previous, config };
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (errorCount > 0) return;
    setSubmitted(stableJson(values));
    onSave(values, changes);
  }

  const canSave = errorCount === 0 && (mode === 'create' || dirty) && !saving;
  // Sending needs a URL and nothing the server would refuse; unfinished drafts can still be saved.
  // The name matters only for saving, so it never blocks a send.
  const sendErrors = Object.keys(issues.errors).filter((key) => key !== 'name').length;
  const canSend =
    Boolean(send) && !send?.sending && sendErrors === 0 && values.urlTemplate.trim() !== '';

  // Why Send is unavailable, shown next to the request bar instead of leaving a silently dead button.
  const sendBlockedReason =
    !send || send.sending
      ? null
      : values.urlTemplate.trim() === ''
        ? 'Enter a URL to send the request.'
        : sendErrors > 0
          ? 'Fix the problems shown below to send.'
          : null;

  function handleSend() {
    if (send && canSend) send.onSend(values);
  }

  // Ctrl+Enter (Cmd+Enter on a Mac) sends from anywhere in the editor.
  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      handleSend();
    }
  }

  // Arrow keys, Home and End move between tabs; only the selected tab is in the Tab order.
  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const next = nextTab(
      event.key,
      tabs.map((item) => item.id),
      tab,
    );
    if (!next) return;
    event.preventDefault();
    setTab(next);
    document.getElementById(sid(`tab-${next}`))?.focus();
  }

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'params', label: 'Params', count: countUsed(values.config.queryParams) },
    { id: 'headers', label: 'Headers', count: countUsed(values.config.headers) },
    {
      id: 'auth',
      label: 'Auth',
      count: values.config.auth || hasAuthorizationHeader(values.config.headers) ? 1 : 0,
    },
    { id: 'body', label: 'Body', count: values.config.body.type === 'none' ? 0 : 1 },
    { id: 'extract', label: 'Save values', count: values.config.extract?.length ?? 0 },
    { id: 'settings', label: 'Settings', count: values.config.timeoutMs === undefined ? 0 : 1 },
    ...(testsPanel ? [{ id: 'tests' as const, label: 'Tests', count: 0 }] : []),
  ];
  const tabProblems: Record<TabId, number> = {
    params: countProblems(issues, 'config.queryParams'),
    headers: countProblems(issues, 'config.headers'),
    auth: countProblems(issues, 'config.auth'),
    body: countProblems(issues, 'config.body'),
    extract: countProblems(issues, 'config.extract'),
    settings: countProblems(issues, 'config.timeoutMs'),
    tests: 0,
  };

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="space-y-4" noValidate>
      <header className="space-y-2">
        {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-64 flex-1">
            <h1 className="text-xs font-medium uppercase tracking-wide text-fg-muted">
              {mode === 'create' ? 'New request' : 'Request'}
            </h1>
            <label htmlFor={sid('req-name')} className="sr-only">
              Name
            </label>
            <input
              id={sid('req-name')}
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
              maxLength={120}
              placeholder="Request name"
              aria-invalid={Boolean(issues.errors['name'])}
              aria-describedby={issues.errors['name'] ? sid('req-name-error') : undefined}
              className="input input-title mt-0.5"
            />
            {issues.errors['name'] && (
              <p id={sid('req-name-error')} className="mt-1 px-2 text-sm text-danger">
                {issues.errors['name']}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* One polite live region, so a change between "unsaved" and "saved" is announced. */}
            <span role="status" className="text-sm">
              {mode === 'create' ? (
                <span className="text-fg-muted">Not saved yet</span>
              ) : dirty ? (
                <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning">
                  ● Unsaved changes
                </span>
              ) : (
                <span className="text-success">
                  <span aria-hidden>✓ </span>Saved
                </span>
              )}
            </span>
            {errorCount > 0 && (
              <span className="text-sm text-danger">
                Fix {errorCount} {errorCount === 1 ? 'problem' : 'problems'} to save.
              </span>
            )}
            <button
              type="submit"
              disabled={!canSave}
              title={
                mode === 'edit' && !dirty && !saving ? 'There are no changes to save.' : undefined
              }
              className="btn btn-secondary"
            >
              {saving ? 'Saving…' : mode === 'create' ? 'Create request' : 'Save'}
            </button>
            {actions}
          </div>
        </div>
      </header>

      {generalError && (
        <p role="alert" className="notice notice-danger">
          {generalError}
        </p>
      )}

      <section aria-label="Request bar" className="card space-y-3 p-3">
        <div className="flex flex-wrap items-start gap-2">
          <div>
            <label htmlFor={sid('req-method')} className="sr-only">
              Method
            </label>
            <select
              id={sid('req-method')}
              value={values.method}
              data-method={values.method}
              onChange={(e) => set('method', e.target.value as HttpMethod)}
              className="input input-mono w-auto pr-8 font-semibold"
            >
              {HTTP_METHODS.map((method) => (
                <option key={method} value={method} data-method={method}>
                  {method}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-64 flex-1">
            <label htmlFor={sid('req-url')} className="sr-only">
              URL
            </label>
            <input
              id={sid('req-url')}
              value={values.urlTemplate}
              onChange={(e) => set('urlTemplate', e.target.value)}
              placeholder="{{baseUrl}}/users"
              spellCheck={false}
              aria-invalid={Boolean(issues.errors['urlTemplate'])}
              aria-describedby={sid('req-url-message')}
              className="input input-mono"
            />
          </div>
          {send &&
            (send.sending ? (
              <button type="button" onClick={send.onCancel} className="btn btn-secondary">
                <span
                  aria-hidden
                  className="size-3 animate-spin rounded-full border-2 border-neutral-400 border-t-transparent"
                />
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                disabled={!canSend}
                aria-keyshortcuts="Control+Enter"
                aria-describedby={sendBlockedReason ? sid('req-url-message') : undefined}
                title="Send (Ctrl+Enter)"
                className="btn btn-primary min-w-20 max-sm:w-full"
              >
                Send
              </button>
            ))}
        </div>

        <div id={sid('req-url-message')} className="space-y-1 text-sm">
          {issues.errors['urlTemplate'] && (
            <p className="text-danger">Error: {issues.errors['urlTemplate']}</p>
          )}
          {!issues.errors['urlTemplate'] && issues.warnings['urlTemplate'] && (
            <p className="text-warning">Warning: {issues.warnings['urlTemplate']}</p>
          )}
          {placeholderNote && <p className="text-warning">Warning: {placeholderNote}</p>}
          {urlResolution.preview !== null && urlResolution.unresolved.length === 0 && (
            <p className="break-all font-mono text-xs text-fg-secondary">
              Resolves to: {urlResolution.preview}
            </p>
          )}
          {sendBlockedReason && !issues.errors['urlTemplate'] && (
            <p className="text-fg-muted">{sendBlockedReason}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <EnvironmentSelector active={environment} />
          {send && (
            <p className="field-hint text-xs">
              {mode === 'edit' && dirty
                ? 'Send uses the edits in this tab, saved or not.'
                : 'Send uses what is in this tab.'}
            </p>
          )}
        </div>
      </section>

      <details open={initial.description !== ''} className="text-sm">
        <summary className="w-fit cursor-pointer rounded-md px-1 text-fg-secondary hover:text-brand-700">
          Description
          {values.description !== '' && <span className="ml-1 text-fg-muted">(added)</span>}
        </summary>
        <div className="mt-2">
          <label htmlFor={sid('req-description')} className="sr-only">
            Description
          </label>
          <textarea
            id={sid('req-description')}
            value={values.description}
            onChange={(e) => set('description', e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="What does this request do?"
            className="input"
          />
        </div>
      </details>

      <div
        className={`grid gap-4 xl:items-start ${
          usedNames.length > 0 ? 'xl:grid-cols-[minmax(0,1fr)_17rem]' : ''
        }`}
      >
        {/* min-w-0: a grid item would otherwise grow to fit the unwrapped tabs. */}
        <div className="card min-w-0 px-4 pb-4 pt-2">
          <div className="flex items-end gap-2">
            <div
              role="tablist"
              aria-label="Request configuration"
              onKeyDown={onTabKeyDown}
              // On a phone the tabs scroll sideways instead of spilling out of the card.
              className="flex min-w-0 flex-1 gap-1 border-b border-line max-sm:overflow-x-auto"
            >
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={sid(`tab-${item.id}`)}
                  aria-selected={tab === item.id}
                  aria-controls={sid(`panel-${item.id}`)}
                  tabIndex={tab === item.id ? 0 : -1}
                  onClick={() => setTab(item.id)}
                  className={`shrink-0 whitespace-nowrap rounded-t-md border-b-2 px-3 py-2 text-sm transition-colors max-sm:px-2.5 sm:-mb-px ${
                    tab === item.id
                      ? 'border-brand-600 font-medium text-brand-700'
                      : 'border-transparent text-fg-secondary hover:text-brand-700'
                  }`}
                >
                  {item.label}
                  {item.count > 0 && (
                    <span className="ml-1 text-xs text-fg-muted">({item.count})</span>
                  )}
                  {tabProblems[item.id] > 0 && (
                    <>
                      <span aria-hidden className="ml-1 text-warning">
                        ●
                      </span>
                      <span className="sr-only"> has problems</span>
                    </>
                  )}
                </button>
              ))}
            </div>
            <span className="pb-2">
              <HelpTip key={tab} topic={TAB_HELP[tab]} />
            </span>
          </div>

          <div
            role="tabpanel"
            id={sid(`panel-${tab}`)}
            aria-labelledby={sid(`tab-${tab}`)}
            className="pt-4"
          >
            {tab === 'params' && (
              <KeyValueEditor
                label="Parameter"
                basePath="config.queryParams"
                rows={values.config.queryParams}
                onChange={(queryParams) => setConfig({ queryParams })}
                issues={issues}
                emptyHint="Query parameters are added to the URL as ?name=value."
              />
            )}
            {tab === 'headers' && (
              <KeyValueEditor
                label="Header"
                basePath="config.headers"
                rows={values.config.headers}
                onChange={(headers) => setConfig({ headers })}
                issues={issues}
                emptyHint="Headers are sent with the request. Use the Auth tab for credentials."
              />
            )}
            {tab === 'auth' && (
              <AuthEditor
                auth={values.config.auth}
                headers={values.config.headers}
                urlTemplate={values.urlTemplate}
                issues={issues}
                onChange={setAuth}
                onShowTab={setTab}
              />
            )}
            {tab === 'body' && (
              <BodyEditor
                body={values.config.body}
                onChange={(body) => setConfig({ body })}
                issues={issues}
              />
            )}
            {tab === 'extract' && (
              <ExtractEditor
                rows={values.config.extract ?? []}
                onChange={setExtract}
                issues={issues}
                hasEnvironment={environment.id !== null}
              />
            )}
            {tab === 'tests' && testsPanel?.({ dirty })}
            {tab === 'settings' && (
              <div>
                <label htmlFor={sid('req-timeout')} className="field-label">
                  Timeout (milliseconds)
                </label>
                <input
                  id={sid('req-timeout')}
                  type="number"
                  min={MIN_TIMEOUT_MS}
                  max={MAX_TIMEOUT_MS}
                  step={1}
                  value={values.config.timeoutMs ?? ''}
                  onChange={(e) => changeTimeout(e.target.value)}
                  placeholder={String(DEFAULT_TIMEOUT_MS)}
                  aria-invalid={Boolean(issues.errors['config.timeoutMs'])}
                  aria-describedby={sid('req-timeout-hint')}
                  className="input mt-1 w-40"
                />
                <p id={sid('req-timeout-hint')} className="field-hint mt-1 text-xs">
                  Leave empty for the default of {DEFAULT_TIMEOUT_MS / 1000} seconds. Maximum{' '}
                  {MAX_TIMEOUT_MS / 1000} seconds.
                </p>
                {issues.errors['config.timeoutMs'] && (
                  <p className="mt-1 text-sm text-danger">
                    Error: {issues.errors['config.timeoutMs']}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
        <EnvironmentCard active={environment} usedNames={usedNames} />
      </div>
    </form>
  );
}
