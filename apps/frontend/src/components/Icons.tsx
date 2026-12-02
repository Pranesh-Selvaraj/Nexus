import type { ReactNode } from 'react';

/**
 * Shell icons. One stroke weight, one grid (24), `currentColor` — so an icon
 * inherits the colour of the text it sits next to instead of carrying its own.
 */
function Svg({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? 'h-4 w-4'}
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const IconHome = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
  </Svg>
);

export const IconTopics = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
  </Svg>
);

export const IconBook = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a1.5 1.5 0 0 0-1.5-1.5H5.5A1.5 1.5 0 0 1 4 16z" />
    <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 0 20 16z" />
  </Svg>
);

export const IconDots = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconChevronDown = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="m6 9.5 6 6 6-6" />
  </Svg>
);

export const IconCalendar = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Svg>
);

export const IconNotes = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M5 4.5h9.5L19 9v10.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1Z" />
    <path d="M14 4.5V9h4.5M8 13h8M8 16.5h5" />
  </Svg>
);

export const IconSettings = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 13.7H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 20.9 10H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Svg>
);

export const IconLogout = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M15 4.5h2.5A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5H15" />
    <path d="M11 8 7 12l4 4M7 12h9" />
  </Svg>
);

export const IconPlus = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const IconSearch = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  </Svg>
);

export const IconChevronUpDown = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="m8 9 4-4 4 4M8 15l4 4 4-4" />
  </Svg>
);

export const IconArrowLeft = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M19 12H5m0 0 6-6m-6 6 6 6" />
  </Svg>
);

export const IconMenu = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
);

export const IconPanelLeft = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M9.5 4v16" />
  </Svg>
);

export const IconLanguage = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.4 3.7 5.3 3.7 8.5s-1.3 6.1-3.7 8.5c-2.4-2.4-3.7-5.3-3.7-8.5S9.6 5.9 12 3.5Z" />
  </Svg>
);

/** A flask: the playground where a prompt is tried before it is saved. */
export const IconFlask = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M9 3.5h6M10 3.5v5.2L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 8.7V3.5" />
    <path d="M7.2 14h9.6" />
  </Svg>
);

/** A bell: notifications waiting for you. */
export const IconBell = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5Z" />
    <path d="M10 19a2 2 0 0 0 4 0" />
  </Svg>
);

export const IconPencil = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16z" />
    <path d="M14 6l4 4" />
  </Svg>
);

export const IconTrash = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M4 7h16" />
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
    <path d="M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7" />
    <path d="M10 11v6M14 11v6" />
  </Svg>
);

export const IconDownload = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <path d="M12 4v10" />
    <path d="M8 10.5 12 14.5l4-4" />
    <path d="M5 18.5h14" />
  </Svg>
);

export const IconUsers = ({ className }: { className?: string }) => (
  <Svg className={className}>
    <circle cx="9.5" cy="8.5" r="3" />
    <path d="M4 19c0-3 2.5-4.8 5.5-4.8S15 16 15 19" />
    <path d="M16 6.2a3 3 0 0 1 0 5.6" />
    <path d="M17.5 14.6c1.9.5 3 2 3 4.4" />
  </Svg>
);
