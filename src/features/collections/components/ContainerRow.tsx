import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, MenuItem, MenuLink } from '../../../components/Menu';
import { ApiError } from '../../../lib/api-client';
import { useCollectionActions, useCollectionTree } from '../hooks/useCollections';
import { findFolder, folderSiblings, orderAfterMove } from '../tree-utils';
import { MoveDialog } from './MoveDialog';
import { InlineNameForm } from './InlineNameForm';

type Props = {
  kind: 'collection' | 'folder';
  id: string;
  collectionId: string;
  name: string;
  /** While searching, matches must stay visible, so the row cannot be collapsed. */
  forceExpanded?: boolean;
  children: ReactNode;
};

type Mode = 'idle' | 'rename' | 'new-folder' | 'confirm-delete' | 'move';

/** The address of the page that shows a collection's or folder's contents. */
export const containerHref = (kind: 'collection' | 'folder', id: string) =>
  kind === 'collection' ? `/collections/${id}` : `/folders/${id}`;

/** One collection or folder in the tree: name, expand/collapse, an actions menu and its contents. */
export function ContainerRow({
  kind,
  id,
  collectionId,
  name,
  forceExpanded = false,
  children,
}: Props) {
  const actions = useCollectionActions();
  const { data: tree } = useCollectionTree();
  // Only folders can be moved here; a collection stays where it is.
  const position = kind === 'folder' && tree ? folderSiblings(tree, id) : undefined;
  const located = kind === 'folder' && tree ? findFolder(tree, id) : undefined;
  const parentFolderId = located?.folderPath[located.folderPath.length - 2]?.id ?? null;
  const busy = actions.reorderFolders.isPending;
  const reorder = (direction: 'up' | 'down') => {
    const ids = position ? orderAfterMove(position.siblings, id, direction) : null;
    if (ids) actions.reorderFolders.mutate({ collectionId, parentFolderId, ids });
  };
  const [mode, setMode] = useState<Mode>('idle');
  const [collapsed, setCollapsed] = useState(false);
  const expanded = forceExpanded || !collapsed;

  const rename = kind === 'collection' ? actions.renameCollection : actions.renameFolder;
  const remove = kind === 'collection' ? actions.deleteCollection : actions.deleteFolder;

  const newRequestHref =
    kind === 'collection'
      ? `/requests/new?collectionId=${collectionId}`
      : `/requests/new?collectionId=${collectionId}&folderId=${id}`;

  return (
    <li>
      <div className="group flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => setCollapsed(expanded)}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} ${name}`}
          disabled={forceExpanded}
          className="w-5 shrink-0 rounded text-xs text-fg-muted hover:bg-brand-50 hover:text-brand-700 disabled:cursor-default disabled:hover:bg-transparent"
        >
          {expanded ? '▾' : '▸'}
        </button>
        <NavLink
          to={containerHref(kind, id)}
          end
          className={({ isActive }) =>
            `min-w-0 flex-1 truncate rounded-md px-1.5 py-1 text-sm transition-colors ${
              kind === 'collection' ? 'font-semibold' : ''
            } ${
              isActive
                ? 'bg-brand-50 text-brand-700'
                : 'font-medium text-neutral-800 hover:bg-brand-50/70 hover:text-brand-700'
            }`
          }
        >
          {name}
        </NavLink>
        <Menu
          label={`Actions for ${name}`}
          trigger={<span aria-hidden>⋯</span>}
          triggerClassName="btn btn-ghost btn-sm px-1.5 opacity-0 hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100"
        >
          <MenuLink to={newRequestHref}>New request</MenuLink>
          <MenuItem onSelect={() => setMode('new-folder')}>New folder</MenuItem>
          <MenuItem onSelect={() => setMode('rename')}>Rename</MenuItem>
          {kind === 'folder' && (
            <>
              <MenuItem onSelect={() => setMode('move')}>Move…</MenuItem>
              <MenuItem
                disabled={busy || !position || position.index <= 0}
                onSelect={() => reorder('up')}
              >
                Move up
              </MenuItem>
              <MenuItem
                disabled={busy || !position || position.index >= position.siblings.length - 1}
                onSelect={() => reorder('down')}
              >
                Move down
              </MenuItem>
            </>
          )}
          <MenuItem danger onSelect={() => setMode('confirm-delete')}>
            Delete
          </MenuItem>
        </Menu>
      </div>

      {actions.reorderFolders.error && (
        <p role="alert" className="px-2 text-xs text-danger">
          Could not change the order. The list has been reloaded.
        </p>
      )}

      {mode === 'move' && tree && kind === 'folder' && (
        <MoveDialog
          kind="folder"
          name={name}
          tree={tree}
          current={{ collectionId, folderId: parentFolderId }}
          excludeFolderId={id}
          lockCollection
          pending={actions.moveFolder.isPending}
          error={actions.moveFolder.error}
          onClose={() => setMode('idle')}
          onConfirm={(place) =>
            actions.moveFolder.mutate(
              { id, parentFolderId: place.folderId },
              { onSuccess: () => setMode('idle') },
            )
          }
        />
      )}

      {mode === 'rename' && (
        <InlineNameForm
          label={`New name for ${name}`}
          initialValue={name}
          submitLabel="Save"
          pending={rename.isPending}
          error={rename.error}
          onCancel={() => setMode('idle')}
          onSubmit={(newName) =>
            rename.mutate({ id, name: newName }, { onSuccess: () => setMode('idle') })
          }
        />
      )}

      {mode === 'new-folder' && (
        <InlineNameForm
          label="Folder name"
          submitLabel="Create folder"
          pending={actions.createFolder.isPending}
          error={actions.createFolder.error}
          onCancel={() => setMode('idle')}
          onSubmit={(folderName) =>
            actions.createFolder.mutate(
              { collectionId, parentFolderId: kind === 'folder' ? id : null, name: folderName },
              {
                onSuccess: () => {
                  setMode('idle');
                  setCollapsed(false);
                },
              },
            )
          }
        />
      )}

      {mode === 'confirm-delete' && (
        <div
          role="group"
          aria-label={`Confirm deleting ${name}`}
          className="notice notice-danger mt-1 p-2 text-xs"
        >
          <p>Delete “{name}” and everything inside it? This cannot be undone.</p>
          {remove.error instanceof ApiError && (
            <p role="alert" className="mt-1 text-danger">
              {remove.error.message}
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={remove.isPending}
              onClick={() => remove.mutate(id, { onSuccess: () => setMode('idle') })}
              className="btn btn-danger btn-sm"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setMode('idle')}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {expanded && <ul className="ml-3 space-y-0.5 border-l border-line pl-2">{children}</ul>}
    </li>
  );
}
