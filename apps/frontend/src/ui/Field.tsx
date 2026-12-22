import type { InputHTMLAttributes, ReactNode, Ref } from 'react';

export function Field({
  id,
  label,
  hint,
  error,
  inputRef,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label
          htmlFor={id}
          className="mb-1.5 block text-xs font-medium text-zinc-300"
        >
          {label}
        </label>
        {hint && (
          <span className="mb-1.5 text-[11px] text-zinc-500">{hint}</span>
        )}
      </div>
      <input
        {...props}
        id={id}
        ref={inputRef}
        aria-invalid={error ? true : undefined}
        className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-nexus-500 focus:ring-2 focus:ring-nexus-500/15 disabled:opacity-60"
      />
      {error && <p className="mt-1.5 text-[11px] text-red-300">{error}</p>}
    </div>
  );
}
