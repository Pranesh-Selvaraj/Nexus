import type { SourceLane } from '@nexus/contracts';

/**
 * The two evidence lanes are always named, never represented by colour alone:
 * `My source` is material the learner supplied; `Researched` is a web source
 * Nexus proposed and the learner approved.
 */
export function LaneBadge({
  lane,
  className = '',
}: {
  lane?: SourceLane | null;
  className?: string;
}) {
  const researched = lane === 'researched';
  return (
    <span
      data-lane={researched ? 'researched' : 'learner'}
      className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
        researched
          ? 'border-nexus-700/60 bg-nexus-950/40 text-nexus-300'
          : 'border-line bg-surface-hover/60 text-zinc-400'
      } ${className}`}
    >
      {researched ? 'Researched' : 'My source'}
    </span>
  );
}
