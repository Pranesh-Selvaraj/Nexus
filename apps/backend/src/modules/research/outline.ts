import type { ResearchOutlineItem } from '@nexus/contracts';

/**
 * Deterministic study outline and access/licensing notes for a research
 * proposal. The scout's value is the approved reading list and a realistic
 * plan for it; a template keeps proposal creation fast and predictable even
 * when the chat provider is slow or unavailable.
 */
export function buildOutline(params: {
  goal: string;
  level?: string | null;
  timeframe?: string | null;
}): ResearchOutlineItem[] {
  const goal = params.goal.trim() || 'this topic';
  const level = params.level?.trim();
  const timeframe = params.timeframe?.trim();
  const pace = level
    ? `at a ${level.toLowerCase()} level`
    : 'at a comfortable pace';
  const timeframeClause = timeframe ? ` Pace it across ${timeframe}.` : '';

  return [
    {
      title: 'Orient',
      summary: `Skim the approved sources and note what you already know and what you want to be able to explain about “${goal}”.`,
      minutes: 10,
    },
    {
      title: 'Core ideas',
      summary: `Work through the central explanations ${pace}, asking one grounded question per source you approved.`,
      minutes: 15,
    },
    {
      title: 'Connect and apply',
      summary: `Explain the main ideas in your own words and connect them to one concrete example.${timeframeClause}`,
      minutes: 15,
    },
    {
      title: 'Check and revisit',
      summary:
        'Take a short practice check and revisit anything the evidence ledger marks weak before moving on.',
      minutes: 10,
    },
  ];
}

const LICENCE_NOTES: Array<{ match: RegExp; note: string; access: string }> = [
  {
    match: /(^|\.)arxiv\.org$/i,
    note: 'Open-access preprint — check the paper’s licence (often CC BY) before reusing figures or text.',
    access: 'Open-access paper (fetched as readable text)',
  },
  {
    match: /(^|\.)wikipedia\.org$/i,
    note: 'Openly licensed (CC BY-SA) — cite and link; do not republish wholesale.',
    access: 'Open web page (fetched as readable text)',
  },
  {
    match: /(^|\.)github\.com$/i,
    note: 'Check the repository’s licence before reusing code, diagrams or text.',
    access: 'Public repository page (fetched as readable text)',
  },
  {
    match: /(^|\.)(youtube\.com|youtu\.be)$/i,
    note: 'Video — check the channel’s terms; cite with a timestamp and do not republish the transcript.',
    access: 'Video transcript',
  },
];

export function candidateAccessAndLicence(url: string): {
  accessNote: string;
  licenceNote: string;
} {
  let host = '';
  try {
    host = new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    host = '';
  }
  const known = LICENCE_NOTES.find((entry) => entry.match.test(host));
  if (known) {
    return { accessNote: known.access, licenceNote: known.note };
  }
  return {
    accessNote: 'Open web page (fetched as readable text)',
    licenceNote:
      'Public web page — check the publisher’s terms before reusing more than short quotations.',
  };
}

/** Proposal-level notes: lanes, approval gate, licensing and refresh policy. */
export function buildResearchNotes(candidateCount: number): string[] {
  return [
    `Only the ${candidateCount} proposed link${candidateCount === 1 ? '' : 's'} you tick are added. Nothing is ingested without your approval, and Nexus never refreshes a researched source silently.`,
    'Approved pages are labelled Researched and stay separate from My sources; “My sources only” never retrieves them.',
    'Web content is stored as readable text for citation. Check each publisher’s licence before reusing material beyond short quotations.',
  ];
}
