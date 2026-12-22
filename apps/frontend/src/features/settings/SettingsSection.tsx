import type { ReactNode } from 'react';

import type { SectionId } from './sections';

/**
 * Section shell for the settings page: one card per topic, with a heading that
 * says what the section decides and a one-line explanation of what changes when
 * you touch it. Keeps every section visually identical so the page reads as a
 * list of decisions rather than a pile of controls.
 */
export function SettingsSection({
  id,
  title,
  description,
  scope,
  readOnly,
  children,
  aside,
}: {
  id: SectionId;
  title: string;
  description: string;
  /** `instance` settings apply to everyone; `personal` ones to this browser. */
  scope?: 'instance' | 'personal' | 'account';
  /** Owner-only section seen by a member: explain it instead of hiding it. */
  readOnly?: boolean;
  children: ReactNode;
  /** Optional right-aligned action in the header (e.g. "Test connection"). */
  aside?: ReactNode;
}) {
  return (
    <section
      id={`settings-${id}`}
      aria-labelledby={`settings-${id}-title`}
      className="scroll-mt-3"
    >
      <div className="mb-3 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-surface-hover text-nexus-300 ring-1 ring-inset ring-line"
          >
            <SectionIcon id={id} />
          </span>
          <div className="min-w-0">
            <h2
              id={`settings-${id}-title`}
              className="text-sm font-semibold text-zinc-100"
            >
              {title}
            </h2>
            <p dir="auto" className="mt-0.5 text-xs text-zinc-500">
              {description}
              {scope && (
                <span
                  className={`ms-2 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] uppercase tracking-wide ${
                    scope === 'personal'
                      ? 'bg-surface-hover text-zinc-400'
                      : 'bg-nexus-600/15 text-nexus-300'
                  }`}
                >
                  {scope === 'personal'
                    ? 'this device'
                    : scope === 'account'
                      ? 'this account'
                      : 'this instance'}
                </span>
              )}
              {readOnly && (
                <span className="ms-2 text-[10px] text-amber-400/90">
                  only the instance owner can change these
                </span>
              )}
            </p>
          </div>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** Bordered box inside a section. Use one per logical sub-block. */
export function SettingsCard({
  title,
  description,
  children,
  tone = 'default',
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  tone?: 'default' | 'muted';
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border ${
        tone === 'muted' ? 'border-line bg-surface' : 'border-line bg-surface'
      }`}
    >
      {(title || description) && (
        <div className="border-b border-line px-5 py-2.5">
          {title && (
            <h3 className="text-xs font-semibold text-zinc-200">{title}</h3>
          )}
          {description && (
            <p
              dir="auto"
              className="mt-0.5 text-[11px] leading-relaxed text-zinc-500"
            >
              {description}
            </p>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

const ICONS: Record<SectionId, ReactNode> = {
  models: (
    <>
      <path d="M12 3v2m0 14v2M5.6 5.6l1.4 1.4m10 10 1.4 1.4M3 12h2m14 0h2M5.6 18.4l1.4-1.4m10-10 1.4-1.4" />
      <circle cx="12" cy="12" r="3.2" />
    </>
  ),
  retrieval: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m20 20-4.8-4.8M8 10.5h5M10.5 8v5" />
    </>
  ),
  tutor: (
    <>
      <path d="M4 5.5h16v10H9l-5 4z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  personalization: (
    <>
      <path d="M12 4.5c-2 0-3.5 1.4-3.5 3.2 0 1.2.6 2.2 1.6 2.8-1.3.7-2.1 2-2.1 3.5 0 2.2 1.8 4 4 4s4-1.8 4-4c0-1.5-.8-2.8-2.1-3.5 1-.6 1.6-1.6 1.6-2.8 0-1.8-1.5-3.2-3.5-3.2Z" />
      <path d="M12 7v10" />
    </>
  ),
  vision: (
    <>
      <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12S18 17.5 12 17.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  voice: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </>
  ),
  language: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.5 2.4 3.8 5.3 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.3-3.8-8.5s1.3-6.1 3.8-8.5Z" />
    </>
  ),
  files: (
    <>
      <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.5h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
      <path d="M3.5 12h17" />
    </>
  ),
  jobs: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  access: (
    <>
      <path d="M15.5 8.5a3.5 3.5 0 1 0-3.4 3.5l-6.6 6.6v2h2v-2h2v-2h2l1.7-1.7a3.5 3.5 0 0 0 2.3-1.4" />
      <circle cx="16.5" cy="7.5" r="1" />
    </>
  ),
  notifications: (
    <>
      <path d="M6 9.5a6 6 0 0 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13.5 6 9.5Z" />
      <path d="M10 18a2 2 0 0 0 4 0" />
    </>
  ),
  appearance: (
    <>
      <path d="M4 6.5h16M4 12h16M4 17.5h10" />
      <circle cx="8.5" cy="6.5" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
    </>
  ),
  usage: (
    <>
      <path d="M4 19.5h16" />
      <path d="M7 19.5V11M12 19.5V6M17 19.5v-5.5" />
    </>
  ),
  branding: (
    <>
      <path d="M12 3.5 20 8v8l-8 4.5L4 16V8z" />
      <path d="M12 12v8.5M12 12 4 8M12 12l8-4" />
    </>
  ),
  other: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8.5v.01M12 11.5v4" />
    </>
  ),
};

/** Small stroke icon per section, sized by the caller. */
export function SectionIcon({ id }: { id: SectionId }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
      aria-hidden
    >
      {ICONS[id]}
    </svg>
  );
}
