import { useState } from 'react';

import { Dialog } from './Dialog';

/** Rename a topic or a conversation: one field, Save disabled while empty. */
export function RenameDialog({
  label,
  heading,
  inputLabel,
  initial,
  pending,
  onCancel,
  onSubmit,
}: {
  /** Accessible name of the dialog and its heading. */
  label: string;
  heading: string;
  inputLabel: string;
  initial: string;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);

  return (
    <Dialog label={label} onClose={onCancel}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const next = value.trim();
          if (next !== '' && next !== initial) onSubmit(next);
          else onCancel();
        }}
      >
        <h2 className="text-[13px] font-semibold text-zinc-100">{heading}</h2>
        <input
          data-autofocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={inputLabel}
          className="mt-2 w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-[13px] text-zinc-100 outline-none focus:border-nexus-500"
        />
        <div className="mt-3 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending || value.trim() === ''}
            className="rounded-lg bg-nexus-600 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
          >
            {pending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
