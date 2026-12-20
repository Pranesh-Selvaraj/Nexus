import { Dialog } from './Dialog';

/**
 * An in-app confirmation for destructive actions.
 *
 * `window.confirm` blocks the whole page, cannot be styled, and reads the same
 * for a topic and a conversation; this names the thing being deleted and the
 * consequence, with focus on Cancel so Enter and Escape both do the safe
 * thing and the destructive button is a deliberate second click.
 */
export function ConfirmDialog({
  label,
  heading,
  body,
  confirmLabel,
  pending,
  onCancel,
  onConfirm,
}: {
  /** Accessible name of the dialog and its heading. */
  label: string;
  heading: string;
  body: string;
  confirmLabel: string;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog label={label} onClose={onCancel}>
      <h2 className="text-[13px] font-semibold text-zinc-100">{heading}</h2>
      <p className="mt-1.5 text-[12px] leading-relaxed text-zinc-400">{body}</p>
      <div className="mt-3 flex items-center justify-end gap-1.5">
        <button
          type="button"
          data-autofocus
          onClick={onCancel}
          className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-surface-hover"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onConfirm}
          className="rounded-lg bg-red-900/70 px-2.5 py-1 text-[11px] font-medium text-red-100 hover:bg-red-900 disabled:opacity-40"
        >
          {pending ? 'Deleting…' : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
