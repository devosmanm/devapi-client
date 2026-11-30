import { useState } from 'react';
import { useCollectionActions } from '../hooks/useCollections';
import { InlineNameForm } from './InlineNameForm';

/** The "create collection" form. `onDone` runs after a successful create or a cancel. */
export function CreateCollectionForm({ onDone }: { onDone: () => void }) {
  const { createCollection } = useCollectionActions();
  return (
    <InlineNameForm
      label="Collection name"
      submitLabel="Create collection"
      pending={createCollection.isPending}
      error={createCollection.error}
      onCancel={onDone}
      onSubmit={(name) => createCollection.mutate(name, { onSuccess: onDone })}
    />
  );
}

/** A button that opens the "create collection" form. Used in the empty states. */
export function NewCollectionControl({ startOpen = false }: { startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-primary btn-sm">
        New collection
      </button>
    );
  }
  return <CreateCollectionForm onDone={() => setOpen(false)} />;
}
