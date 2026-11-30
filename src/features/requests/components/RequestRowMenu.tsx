import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, MenuItem } from '../../../components/Menu';
import { ApiError } from '../../../lib/api-client';
import {
  findRequest,
  MoveDialog,
  orderAfterMove,
  requestSiblings,
  useCollectionTree,
  type RequestSummary,
} from '../../collections';
import { useRequestActions } from '../hooks/useRequests';
import { useRequestTabs } from '../tabs/RequestTabsContext';

/**
 * The "⋯" menu on one request in the sidebar: duplicate and delete (with confirmation).
 * Renaming is done in the editor, because saving a new name from here would replace the editor's
 * contents and drop edits the user has not saved yet.
 */
export function RequestRowMenu({ request }: { request: RequestSummary }) {
  const navigate = useNavigate();
  const { closeRequest } = useRequestTabs();
  const { remove, duplicate, move, reorder } = useRequestActions();
  const { data: tree } = useCollectionTree();
  const [confirming, setConfirming] = useState(false);
  const [moving, setMoving] = useState(false);

  const position = tree ? requestSiblings(tree, request.id) : undefined;
  const location = tree ? findRequest(tree, request.id) : undefined;
  const parentFolderId = location?.folderPath[location.folderPath.length - 1]?.id ?? null;
  const step = (direction: 'up' | 'down') => {
    const ids = position ? orderAfterMove(position.siblings, request.id, direction) : null;
    if (ids && location) {
      reorder.mutate({ collectionId: location.collection.id, folderId: parentFolderId, ids });
    }
  };

  const failure = remove.error ?? duplicate.error ?? reorder.error;

  return (
    <>
      <Menu
        label={`Actions for ${request.name}`}
        trigger={<span aria-hidden>⋯</span>}
        triggerClassName="btn btn-ghost btn-sm px-1.5 opacity-0 hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100"
      >
        <MenuItem
          onSelect={() =>
            duplicate.mutate(request.id, {
              onSuccess: (copy) => void navigate(`/requests/${copy.id}`),
            })
          }
        >
          Duplicate
        </MenuItem>
        <MenuItem onSelect={() => setMoving(true)}>Move…</MenuItem>
        <MenuItem
          disabled={reorder.isPending || !position || position.index <= 0}
          onSelect={() => step('up')}
        >
          Move up
        </MenuItem>
        <MenuItem
          disabled={
            reorder.isPending || !position || position.index >= position.siblings.length - 1
          }
          onSelect={() => step('down')}
        >
          Move down
        </MenuItem>
        <MenuItem danger onSelect={() => setConfirming(true)}>
          Delete
        </MenuItem>
      </Menu>

      {moving && tree && location && (
        <MoveDialog
          kind="request"
          name={request.name}
          tree={tree}
          current={{ collectionId: location.collection.id, folderId: parentFolderId }}
          pending={move.isPending}
          error={move.error}
          onClose={() => setMoving(false)}
          onConfirm={(place) =>
            move.mutate({ id: request.id, ...place }, { onSuccess: () => setMoving(false) })
          }
        />
      )}

      {failure && (
        <p role="alert" className="w-full px-2 text-xs text-danger">
          {failure instanceof ApiError ? failure.message : 'Could not reach the server.'}
        </p>
      )}

      {confirming && (
        <div
          role="group"
          aria-label={`Confirm deleting ${request.name}`}
          className="notice notice-danger my-1 w-full p-2 text-xs"
        >
          <p>Delete “{request.name}”? This cannot be undone.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(request.id, {
                  onSuccess: () => {
                    setConfirming(false);
                    // Deleted on purpose: its tab, if open, goes with it.
                    closeRequest(request.id);
                  },
                })
              }
              className="btn btn-danger btn-sm"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}
