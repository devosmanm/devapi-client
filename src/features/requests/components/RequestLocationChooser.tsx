import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadingState } from '../../../components/Skeleton';
import {
  folderOptions,
  NewCollectionControl,
  newRequestHref,
  useCollectionTree,
} from '../../collections';

/**
 * Shown when "New request" is opened without a place to put it. A request can go at the root of
 * a collection or inside any folder: no folder has to be created first.
 */
export function RequestLocationChooser() {
  const navigate = useNavigate();
  const { data, isPending, isError, refetch } = useCollectionTree();
  const [collectionId, setCollectionId] = useState('');
  const [folderId, setFolderId] = useState('');

  const collection = data?.find((item) => item.id === collectionId);
  const folders = collection ? folderOptions(collection.folders) : [];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!collection) return;
    void navigate(
      newRequestHref({ collectionId: collection.id, folderId: folderId || null, label: '' }),
    );
  }

  return (
    <main className="flex-1 p-6 lg:p-8">
      <div className="card max-w-lg space-y-4 p-6">
        <div>
          <h1 className="text-xl font-semibold">Choose a collection first</h1>
          <p className="mt-1 text-sm text-fg-secondary">
            Pick where the new request will live. You can also start from a collection or folder
            menu in the sidebar.
          </p>
        </div>

        {isPending ? (
          <LoadingState label="Loading collections…" rows={2} />
        ) : isError ? (
          <div role="alert" className="notice notice-danger">
            <p>Could not load your collections.</p>
            <button type="button" className="link mt-1 font-medium" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        ) : data.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-fg-secondary">
              You have no collections yet. Create one, then add requests to it.
            </p>
            <NewCollectionControl startOpen />
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="choose-collection" className="field-label">
                Collection
              </label>
              <select
                id="choose-collection"
                value={collectionId}
                onChange={(e) => {
                  setCollectionId(e.target.value);
                  setFolderId('');
                }}
                className="input mt-1"
              >
                <option value="">Select a collection…</option>
                {data.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="choose-folder" className="field-label">
                Folder
              </label>
              <select
                id="choose-folder"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                disabled={!collection}
                className="input mt-1"
              >
                <option value="">Collection root (no folder)</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.label}
                  </option>
                ))}
              </select>
              {!collection && (
                <p className="field-hint mt-1">Select a collection to see its folders.</p>
              )}
            </div>
            <button type="submit" disabled={!collection} className="btn btn-primary">
              Continue
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
