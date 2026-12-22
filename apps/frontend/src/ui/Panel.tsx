import type { ReactNode } from 'react';

/** Surface used for cards and dialogs: one border, one radius, one padding. */
export function Panel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-line bg-surface shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)] ${className}`}
    >
      {children}
    </div>
  );
}
