import { useState } from 'react';

import { fillPromptTemplate } from '@nexus/contracts';

/**
 * Ask for a saved prompt's `{{variables}}` before inserting it.
 *
 * A prompt with an unfilled placeholder is an instruction the model cannot
 * follow, so the composer asks for the values first and inserts only what the
 * learner confirmed. Values are filled in one pass; a blank field leaves its
 * placeholder visible instead of silently emptying the instruction.
 */
export function PromptVariables({
  name,
  names,
  onCancel,
  onInsert,
}: {
  /** The prompt's name, for the heading. */
  name: string;
  names: readonly string[];
  onCancel: () => void;
  onInsert: (values: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const missing = names.some((key) => (values[key] ?? '').trim() === '');

  return (
    <div
      role="dialog"
      aria-label={`Fill in ${name}`}
      className="absolute bottom-full start-0 z-20 mb-2 w-full max-w-md rounded-xl border border-line bg-popover p-3 shadow-xl"
    >
      <p className="text-[10px] uppercase tracking-wider text-zinc-500">
        {name}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (missing) return;
          onInsert(values);
        }}
        className="mt-2 space-y-2"
      >
        {names.map((key) => (
          <label key={key} className="block">
            <span className="text-[11px] text-zinc-400">{key}</span>
            <input
              value={values[key] ?? ''}
              onChange={(event) =>
                setValues((previous) => ({
                  ...previous,
                  [key]: event.target.value,
                }))
              }
              aria-label={key}
              autoFocus={names.indexOf(key) === 0}
              className="mt-0.5 w-full rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-nexus-500"
            />
          </label>
        ))}
        <div className="flex items-center justify-end gap-1.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={missing}
            className="rounded-lg bg-nexus-600 px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-nexus-500 disabled:opacity-40"
          >
            Insert
          </button>
        </div>
      </form>
    </div>
  );
}

/** Convenience for callers: fill a template and return the composer text. */
export function fillForComposer(
  template: string,
  values: Record<string, string>,
): string {
  return fillPromptTemplate(template, values);
}
