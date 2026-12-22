import type { ReactNode } from 'react';

import { NexusLockup } from '../../components/NexusLockup';
import { LocaleToggle } from '../../components/LocaleToggle';

/**
 * Shared shell for the signed-out screens (sign in, registration, invitation).
 *
 * The Nexus lockup is large and centered above the form, matching the Home
 * hero; the form is one compact 20rem column on the bare canvas. The footer
 * keeps the self-hosted line (or invitation expiry) and the language switcher
 * out of the way at the bottom.
 */
export function AuthLayout({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col overflow-y-auto bg-zinc-950 text-zinc-100">
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="flex w-full max-w-[20rem] flex-col">
          <div className="mb-7 flex justify-center">
            <NexusLockup
              title="Nexus"
              className="h-14 w-auto text-zinc-100 sm:h-16"
            />
          </div>
          {children}
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-[11px] text-zinc-500 sm:px-8">
        <div className="min-w-0">{footer}</div>
        <LocaleToggle />
      </footer>
    </div>
  );
}
