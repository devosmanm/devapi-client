import { useState, type FormEvent } from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { ApiError } from '../../../lib/api-client';
import { folderOptions } from '../tree-utils';
import type { CollectionNode } from '../types';

/** Where something is, or where it is going. `folderId` null means the root of the collection. */
export type Place = { collectionId: string; folderId: string | null };

type Props = {
  kind: 'request' | 'folder';
  name: string;
  tree: CollectionNode[];
  current: Place;
  /** For a folder: it, and everything inside it, is not offered as a destination. */
  excludeFolderId?: string;
  /** A folder can only be moved inside its own collection (the backend has no other move). */
  lockCollection?: boolean;
  /** Defaults to moving. A draft's first Save reuses this dialog to choose where to create it. */
  purpose?: 'move' | 'save';
  pending: boolean;
  error: unknown;
  onConfirm: (place: Place) => void;
  onClose: () => void;
};

/**
 * Pick a new place for a request or a folder. Nothing changes until "Move here" is pressed, and
 * the server still checks every rule (limits, nesting depth, loops) and may refuse.
 */
export function MoveDialog({
  kind,
  name,
  tree,
  current,
  excludeFolderId,
  lockCollection = false,
  purpose = 'move',
  pending,
  error,
  onConfirm,
  onClose,
}: Props) {
  const [collectionId, setCollectionId] = useState(current.collectionId);
  const [folderId, setFolderId] = useState(current.folderId ?? '');

  const collection = tree.find((item) => item.id === collectionId);
  const folders = collection ? folderOptions(collection.folders, excludeFolderId) : [];
  // Moving to where it already is does nothing; choosing where to save is always allowed.
  const unchanged =
    purpose === 'move' &&
    collectionId === current.collectionId &&
    (folderId || null) === current.folderId;

  const message =
    error instanceof ApiError
      ? (error.details?.[0]?.message ?? error.message)
      : error
        ? 'Could not reach the server. Try again.'
        : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!unchanged && collection) onConfirm({ collectionId, folderId: folderId || null });
  }

  return (
    <ModalDialog
      label={purpose === 'save' ? `Save ${name}` : `Move ${name}`}
      role="dialog"
      onDismiss={onClose}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <h2 className="text-base font-semibold">
            {purpose === 'save' ? `Save “${name}”` : `Move “${name}”`}
          </h2>
          <p className="mt-1 text-sm text-fg-secondary">
            {purpose === 'save'
              ? `Choose where to save this ${kind}. It can go at the root of a collection or inside a folder.`
              : `Choose where this ${kind} should go. It is placed at the end of that list.`}
          </p>
        </div>

        <div>
          <label htmlFor="move-collection" className="field-label">
            Collection
          </label>
          <select
            id="move-collection"
            value={collectionId}
            data-autofocus
            disabled={lockCollection}
            onChange={(e) => {
              setCollectionId(e.target.value);
              setFolderId('');
            }}
            className="input mt-1"
          >
            {tree.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          {lockCollection && (
            <p className="field-hint mt-1 text-xs">
              A folder can only be moved within its own collection.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="move-folder" className="field-label">
            {kind === 'folder' ? 'Inside folder' : 'Folder'}
          </label>
          <select
            id="move-folder"
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            className="input mt-1"
          >
            <option value="">Collection root (no folder)</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.label}
              </option>
            ))}
          </select>
        </div>

        {message && (
          <p role="alert" className="notice notice-danger text-sm">
            {message}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={unchanged || pending} className="btn btn-primary">
            {pending
              ? purpose === 'save'
                ? 'Saving…'
                : 'Moving…'
              : purpose === 'save'
                ? 'Save here'
                : 'Move here'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
