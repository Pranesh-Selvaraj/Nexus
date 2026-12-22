/**
 * Settings information architecture.
 *
 * The page used to render one long column in the order the backend happened to
 * declare its groups, with the four cards (API keys, webhooks, storage, queue)
 * appended at the bottom. This module owns the grouping instead: every section
 * is a question someone actually asks ("which model answers?", "how much is
 * retrieved?"), and every setting key is claimed by exactly one section through
 * an exact key or a prefix. A key nobody claims falls into a visible "Other"
 * section rather than disappearing, so a new backend setting is never silently
 * hidden — it shows up at the bottom until it is given a home.
 */
export type SectionId =
  | 'models'
  | 'chat'
  | 'retrieval'
  | 'tutor'
  | 'personalization'
  | 'vision'
  | 'voice'
  | 'language'
  | 'files'
  | 'jobs'
  | 'access'
  | 'notifications'
  | 'appearance'
  | 'branding'
  | 'usage'
  | 'other';

/**
 * Rail grouping. The rail is scanned top-down, so groups follow the order a
 * person asks the questions in: what the instance *is* (workspace), what it
 * *teaches* (learning), how it *looks and speaks* (interface).
 */
export type NavGroup = 'workspace' | 'learning' | 'interface';

/**
 * Who a setting affects. Instance settings are stored on the server and apply to
 * everyone; personal ones live in this browser. Mixing the two without saying so
 * is how someone "changes the app" for the whole team by accident.
 */
export type SettingScope = 'instance' | 'personal' | 'account';

export interface SectionDef {
  id: SectionId;
  navGroup: NavGroup;
  scope: SettingScope;
  /** Catalogue keys (`settings.sections.<id>.title/description`). */
  titleKey: string;
  descriptionKey: string;
  /**
   * Owned keys: an entry ending in `.` is a prefix, everything else is an exact
   * key. First section to match wins.
   */
  matches: readonly string[];
  /** Extra words that make a card-only section findable from the search box. */
  searchTerms: string;
}

export const SECTIONS: readonly SectionDef[] = [
  {
    id: 'models',
    navGroup: 'workspace',
    scope: 'instance',
    titleKey: 'settings.sections.models.title',
    descriptionKey: 'settings.sections.models.description',
    // Chat provider, embeddings provider and the optional helper models.
    matches: ['openai.', 'embedding.', 'job.'],
    searchTerms:
      'model provider endpoint api key key base url temperature embedding dimensions chat preset ollama openai groq openrouter jina mistral lm studio opencode',
  },
  {
    id: 'chat',
    navGroup: 'learning',
    scope: 'personal',
    titleKey: 'settings.sections.chat.title',
    descriptionKey: 'settings.sections.chat.description',
    matches: ['chat.'],
    searchTerms:
      'chat model thinking effort reasoning persona follow up suggestions attachments reply style',
  },
  {
    id: 'retrieval',
    navGroup: 'learning',
    scope: 'instance',
    titleKey: 'settings.sections.retrieval.title',
    descriptionKey: 'settings.sections.retrieval.description',
    matches: ['rag.', 'retrieval.'],
    searchTerms:
      'retrieval search chunk overlap topk sources score rerank rewrite weights hybrid context tokens language',
  },
  {
    id: 'tutor',
    navGroup: 'learning',
    scope: 'instance',
    titleKey: 'settings.sections.tutor.title',
    descriptionKey: 'settings.sections.tutor.description',
    matches: ['prompt.', 'study.'],
    searchTerms:
      'persona tutor system prompt answer style behaviour daily goal reviews streak',
  },
  {
    id: 'personalization',
    navGroup: 'learning',
    scope: 'account',
    titleKey: 'settings.sections.personalization.title',
    descriptionKey: 'settings.sections.personalization.description',
    matches: [],
    searchTerms:
      'memory memories personalization remember about me tutor preferences profile goal exam',
  },
  {
    id: 'vision',
    navGroup: 'learning',
    scope: 'instance',
    titleKey: 'settings.sections.vision.title',
    descriptionKey: 'settings.sections.vision.description',
    matches: ['vision.'],
    searchTerms: 'image picture ocr scanned photo description model base url',
  },
  {
    id: 'voice',
    navGroup: 'learning',
    scope: 'instance',
    titleKey: 'settings.sections.voice.title',
    descriptionKey: 'settings.sections.voice.description',
    matches: ['voice.'],
    searchTerms:
      'speech transcription dictation tts stt voice audio microphone read aloud retention storage cap correction',
  },
  {
    id: 'language',
    navGroup: 'learning',
    scope: 'instance',
    titleKey: 'settings.sections.language.title',
    descriptionKey: 'settings.sections.language.description',
    matches: ['language.'],
    searchTerms:
      'language learning target native level cefr vocabulary dictation translation',
  },
  {
    id: 'usage',
    navGroup: 'workspace',
    scope: 'instance',
    titleKey: 'settings.sections.usage.title',
    descriptionKey: 'settings.sections.usage.description',
    matches: ['usage.'],
    searchTerms: 'usage tokens cost spend price budget answers',
  },
  {
    id: 'files',
    navGroup: 'workspace',
    scope: 'instance',
    titleKey: 'settings.sections.files.title',
    descriptionKey: 'settings.sections.files.description',
    matches: ['server.', 'storage.'],
    searchTerms:
      'upload size limit quota disk usage trash retention delete bytes storage',
  },
  {
    id: 'jobs',
    navGroup: 'workspace',
    scope: 'instance',
    titleKey: 'settings.sections.jobs.title',
    descriptionKey: 'settings.sections.jobs.description',
    matches: [],
    searchTerms:
      'queue job indexing worker waiting active failed delayed retry drop embedding',
  },
  {
    id: 'access',
    navGroup: 'workspace',
    scope: 'instance',
    titleKey: 'settings.sections.access.title',
    descriptionKey: 'settings.sections.access.description',
    matches: ['auth.', 'features.'],
    searchTerms:
      'api key token session ttl login webhook signature integration access revoke',
  },
  {
    id: 'notifications',
    navGroup: 'workspace',
    scope: 'instance',
    titleKey: 'settings.sections.notifications.title',
    descriptionKey: 'settings.sections.notifications.description',
    matches: [],
    searchTerms:
      'notifications bell unread digest email comments failures membership',
  },
  {
    id: 'appearance',
    navGroup: 'interface',
    scope: 'personal',
    titleKey: 'settings.sections.appearance.title',
    descriptionKey: 'settings.sections.appearance.description',
    // Card-only: the interface language and the shortcut table are per device.
    matches: [],
    searchTerms: 'appearance language interface direction theme shortcuts keys',
  },
  {
    id: 'branding',
    navGroup: 'interface',
    scope: 'instance',
    titleKey: 'settings.sections.branding.title',
    descriptionKey: 'settings.sections.branding.description',
    // The app name applies to everyone, so it is not part of Appearance.
    matches: ['ui.appName'],
    searchTerms: 'branding app name browser title instance identity',
  },
  {
    id: 'other',
    navGroup: 'interface',
    scope: 'instance',
    titleKey: 'settings.sections.other.title',
    descriptionKey: 'settings.sections.other.description',
    matches: [],
    searchTerms: 'other unclassified',
  },
];

const OTHER: SectionDef = SECTIONS[SECTIONS.length - 1]!;

/** Rail groups in display order, with the catalogue key for their label. */
export const NAV_GROUPS: ReadonlyArray<{
  id: NavGroup;
  labelKey: string;
}> = [
  { id: 'workspace', labelKey: 'settings.navGroups.workspace' },
  { id: 'learning', labelKey: 'settings.navGroups.learning' },
  { id: 'interface', labelKey: 'settings.navGroups.interface' },
];

/** Which section owns a setting key. Unclaimed keys land in `other`. */
export function sectionFor(key: string): SectionId {
  for (const section of SECTIONS) {
    for (const rule of section.matches) {
      if (rule.endsWith('.')) {
        if (key.startsWith(rule)) return section.id;
      } else if (key === rule) {
        return section.id;
      }
    }
  }
  return OTHER.id;
}

/** Case-insensitive "does any of these fields contain the query" test. */
export function matchesQuery(
  fields: readonly string[],
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => field.toLowerCase().includes(needle));
}

export interface SearchableSetting {
  key: string;
  def: { label: string; description: string; group: string };
}

/**
 * Section-level search. A section stays visible when one of its settings or one
 * of its own search terms matches, so searching "queue" finds the background
 * jobs section even though it holds no settings rows.
 */
export function sectionMatches(
  section: SectionDef,
  settings: readonly SearchableSetting[],
  title: string,
  description: string,
  query: string,
): boolean {
  if (!query.trim()) return true;
  if (matchesQuery([title, description, section.searchTerms], query)) {
    return true;
  }
  return settings.some(
    (setting) =>
      sectionFor(setting.key) === section.id &&
      matchesQuery(
        [setting.def.label, setting.def.description, setting.key],
        query,
      ),
  );
}

/** Group settings by section, preserving the section order above. */
export function groupSettings<T extends SearchableSetting>(
  settings: readonly T[],
): Map<SectionId, T[]> {
  const grouped = new Map<SectionId, T[]>();
  for (const section of SECTIONS) grouped.set(section.id, []);
  for (const setting of settings) {
    grouped.get(sectionFor(setting.key))!.push(setting);
  }
  return grouped;
}
