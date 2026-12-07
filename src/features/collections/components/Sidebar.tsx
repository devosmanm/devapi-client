import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, MenuItem } from '../../../components/Menu';
import { NEW_BUTTON_CLASS, PlusIcon } from '../../../components/icons';
import { LoadError } from '../../../components/LoadError';
import { Skeleton } from '../../../components/Skeleton';
import { useCollectionActions, useCollectionTree } from '../hooks/useCollections';
import { newRequestHref, useTreeContext } from '../hooks/useTreeContext';
import { CollectionTree, type RequestActions } from './CollectionTree';
import { InlineNameForm } from './InlineNameForm';
import { CreateCollectionForm } from './NewCollectionControl';
import { HelpTip } from '../../help';

type Props = {
  /** Shown above the actions, for example the workspace name. */
  title: string;
  /** Links to other areas (Environments, History), shown between the New menu and the tree. */
  navigation?: ReactNode;
  requestActions?: RequestActions;
  /** Start with the new-collection form open (the folded strip asks for this when it opens the sidebar). */
  startCreating?: 'collection' | null;
  /** Called once that request has been taken, so it is not repeated. */
  onStartedCreating?: () => void;
  /** When given, the New menu offers to import from cURL or Postman. */
  onImport?: (source: ImportSource) => void;
};

type Creating = 'collection' | 'folder' | null;
export type ImportSource = 'curl' | 'postman';

/**
 * The sidebar content: the workspace name with a + that opens the New menu, the main links and the
 * collection tree. Searching is done with
 * the search box in the top bar (Ctrl+K). The app shell decides where this sits and whether it is
 * folded.
 */
export function Sidebar({
  title,
  navigation,
  requestActions,
  startCreating = null,
  onStartedCreating,
  onImport,
}: Props) {
  const { data, isPending, isError, error, refetch } = useCollectionTree();
  const context = useTreeContext(data);
  const navigate = useNavigate();
  const { createFolder } = useCollectionActions();
  const [creating, setCreating] = useState<Creating>(startCreating);
  useEffect(() => {
    if (startCreating) onStartedCreating?.();
  }, [startCreating, onStartedCreating]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      {/* The workspace name, with a + that opens the New menu (it replaces the big New button). */}
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-semibold text-fg" title={title}>
          {title}
        </p>
        <Menu
          label="New"
          title="New collection, request or folder"
          align="right"
          trigger={<PlusIcon className="size-3.5" />}
          triggerClassName={NEW_BUTTON_CLASS}
        >
          <MenuItem onSelect={() => setCreating('collection')}>New collection</MenuItem>
          <MenuItem onSelect={() => void navigate(newRequestHref(context))}>New request</MenuItem>
          {onImport && <MenuItem onSelect={() => onImport('curl')}>Import from cURL…</MenuItem>}
          {onImport && (
            <MenuItem onSelect={() => onImport('postman')}>Import from Postman…</MenuItem>
          )}
          {context && (
            <MenuItem onSelect={() => setCreating('folder')}>
              New folder in {context.label}
            </MenuItem>
          )}
        </Menu>
      </div>

      {creating === 'collection' && <CreateCollectionForm onDone={() => setCreating(null)} />}
      {creating === 'folder' && context && (
        <InlineNameForm
          label={`Folder name (in ${context.label})`}
          submitLabel="Create folder"
          pending={createFolder.isPending}
          error={createFolder.error}
          onCancel={() => setCreating(null)}
          onSubmit={(name) =>
            createFolder.mutate(
              { collectionId: context.collectionId, parentFolderId: context.folderId, name },
              { onSuccess: () => setCreating(null) },
            )
          }
        />
      )}

      {navigation}

      <nav
        aria-label="Collections"
        className="-mx-1 min-h-0 flex-1 overflow-y-auto border-t border-line px-1 pt-3"
      >
        <div className="mb-2 flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Collections
          </h3>
          <HelpTip topic="collections" />
        </div>

        {isPending && (
          <div role="status" aria-busy="true" className="space-y-2">
            <p className="sr-only">Loading collections…</p>
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-5/6" />
            <Skeleton className="h-6 w-2/3" />
          </div>
        )}

        {isError && (
          <LoadError error={error} what="your collections" onRetry={() => void refetch()} />
        )}

        {data && data.length === 0 && (
          <p className="text-sm text-fg-secondary">
            No collections yet. Create one from the main panel.
          </p>
        )}

        {data && data.length > 0 && (
          <CollectionTree collections={data} requestActions={requestActions} />
        )}
      </nav>
    </div>
  );
}
