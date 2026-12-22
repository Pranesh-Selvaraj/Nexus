import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useAvailableLocales, useTranslation } from '../../i18n';
import { LocaleToggle } from '../../components/LocaleToggle';
import { trpc } from '../../platform/trpc';
import { useChatPreferences } from '../../platform/chat-preferences';
import { useMediaQuery } from '../../platform/useMediaQuery';
import { modifierLabel, SHORTCUTS } from '../../platform/shortcuts';
import { useThemePreference, type ThemePreference } from '../../platform/theme';
import {
  ACCENT_OPTIONS,
  currentAppearance,
  DEFAULT_APPEARANCE,
  setAppearance,
  type Appearance,
} from '../../platform/appearance';
import { IconArrowLeft } from '../../components/Icons';
import { ApiKeysCard } from './ApiKeysCard';
import { JobsCard } from './JobsCard';
import { StorageCard } from './StorageCard';
import { WebhooksCard } from './WebhooksCard';
import { AutomationsCard } from './AutomationsCard';
import { UsageCard } from './UsageCard';
import {
  SettingsNav,
  SettingsTabs,
  type NavGroupBlock,
  type NavItem,
} from './SettingsNav';
import { ConnectionsPanel } from './ConnectionsPanel';
import { PromptLibraryCard } from '../prompts/PromptLibraryCard';
import { AccountsCard, SessionsCard } from './SessionsCard';
import { DigestCard } from './DigestCard';
import { ProactiveCard } from './ProactiveCard';
import { BudgetUsageLine } from './BudgetUsageLine';
import { MemoryCard } from './MemoryCard';
import { AnswerAlertsCard } from './AnswerAlertsCard';
import { EvaluationCard } from './EvaluationCard';
import { SettingsCard, SettingsSection } from './SettingsSection';
import {
  CHAT_PRESETS,
  EMBEDDING_PRESETS,
  presetValuesFor,
  type ProviderPreset,
} from './presets';
import {
  groupSettings,
  NAV_GROUPS,
  SECTIONS,
  sectionMatches,
  type SectionId,
} from './sections';

// Curated rail: the settings a learner or owner actually uses day to day.
// Low-value operator knobs (chunk weights, queue admin, storage quotas,
// branding, OCR internals) stay in the registry and API but leave the page
// uncluttered.
const VISIBLE_SECTIONS: readonly SectionId[] = [
  'models',
  'retrieval',
  'usage',
  'access',
  'chat',
  'tutor',
  'personalization',
  'notifications',
  'appearance',
];

/**
 * Settings, grouped by the decision they govern rather than by the module that
 * happens to own the key. The rail is a category picker: selecting one shows
 * just that category, so the page is a set of focused screens instead of one
 * long column. The search box filters categories, settings and card-level
 * concepts ("queue", "webhook") at once.
 *
 * Saving stays explicit and batched: edits are drafts until "Save changes",
 * because several settings are only valid together (chunk overlap < chunk
 * size) and the server validates the batch.
 */
export function SettingsPanel({ onBack }: { onBack?: () => void } = {}) {
  const { t } = useTranslation();
  const packs = useAvailableLocales();
  const utils = trpc.useUtils();
  const settings = trpc.settings.list.useQuery(undefined);
  const modelOptions = trpc.chat.modelOptions.useQuery(undefined);
  const [chatPrefs, setChatPreferences] = useChatPreferences();
  const updateSetting = trpc.settings.update.useMutation({
    onSuccess: () => void utils.settings.list.invalidate(),
  });
  const updateMany = trpc.settings.updateMany.useMutation();
  const testOpenAI = trpc.settings.testOpenAI.useMutation();
  const saving = updateSetting.isPending || updateMany.isPending;

  // Draft values (raw). Secret fields are edited via the "Change" toggle.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [secretDrafts, setSecretDrafts] = useState<Record<string, string>>({});
  const [secretMode, setSecretMode] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useThemePreference();
  const [appearance, setAppearanceState] = useState<Appearance>(() =>
    typeof localStorage === 'undefined'
      ? DEFAULT_APPEARANCE
      : currentAppearance(),
  );
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<SectionId>('models');
  const [resetArmed, setResetArmed] = useState(false);
  // One search box, two homes: the rail on wide screens, the header below `lg`.
  const wide = useMediaQuery('(min-width: 1024px)');
  const scrollRef = useRef<HTMLDivElement>(null);

  const data = useMemo(() => settings.data ?? [], [settings.data]);

  // The save confirmation is a receipt, not a state: drop it after a moment so
  // it does not look like the page is still busy.
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(null), 6000);
    return () => clearTimeout(timer);
  }, [saved]);

  // Keep drafts in sync when the server data changes (render-phase
  // adjustment - the React-documented alternative to setState-in-effect).
  const [prevData, setPrevData] = useState(data);
  if (prevData !== data) {
    setPrevData(data);
    setDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const s of data) {
        next[s.key] = s.def.type === 'secret' ? (prev[s.key] ?? '') : s.value;
      }
      return next;
    });
  }

  const permissions = trpc.settings.permissions.useQuery(undefined);
  const canEditInstance = permissions.data?.canEditInstance ?? true;

  const dirtyCount = useMemo(
    () =>
      data.filter((s) => {
        if (s.def.type === 'secret') {
          return (secretDrafts[s.key] ?? '') !== '';
        }
        return (drafts[s.key] ?? s.value) !== s.value;
      }).length,
    [data, drafts, secretDrafts],
  );

  async function saveAll() {
    setError(null);
    setSaved(null);

    // One validated batch: cross-field invariants (chunk overlap < chunk
    // size) are checked against the final state, not the save order.
    const values: Record<string, string> = {};
    for (const s of data) {
      if (s.def.type === 'secret') {
        const value = secretDrafts[s.key] ?? '';
        if (value !== '') values[s.key] = value;
      } else {
        const value = drafts[s.key] ?? s.value;
        if (value !== s.value) values[s.key] = value;
      }
    }
    if (Object.keys(values).length === 0) return;

    try {
      await updateMany.mutateAsync({ values });
      setSecretDrafts({});
      setSaved('Settings saved — new requests pick them up immediately.');
      void utils.settings.list.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  }

  async function resetAll() {
    setError(null);
    setSaved(null);
    setResetArmed(false);
    try {
      const values: Record<string, string> = {};
      for (const s of data) values[s.key] = '';
      await updateMany.mutateAsync({ values });
      setDrafts({});
      setSecretDrafts({});
      setSaved('All settings reset to defaults.');
      void utils.settings.list.invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset settings');
    }
  }

  const listModels = trpc.settings.listModels.useMutation();
  const listEmbeddingModels = trpc.settings.listEmbeddingModels.useMutation();

  async function pickModel(
    key: 'openai.model' | 'openai.embeddingModel',
    model: string,
  ) {
    setDrafts((p) => ({ ...p, [key]: model }));
    await updateSetting.mutateAsync({ key, value: model });
    void utils.settings.list.invalidate();
  }

  /**
   * Apply a provider preset. A chat preset writes the chat base URL and, for
   * providers that publish embeddings from another origin (OpenCode Zen/Go),
   * the embedding base URL in the same batch — the two bases differ and using
   * the chat one for embeddings is what made the connection test look like a
   * rejected key (issue #175).
   */
  async function applyPreset(
    key: 'openai.baseUrl' | 'openai.embeddingBaseUrl',
    preset: ProviderPreset,
  ) {
    const values =
      key === 'openai.baseUrl'
        ? presetValuesFor(preset, {
            embeddingModel: liveValue('openai.embeddingModel'),
          })
        : { [key]: preset.baseUrl };
    try {
      await updateMany.mutateAsync({ values });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply preset');
      return;
    }
    setDrafts((p) => ({ ...p, ...values }));
    setError(null);
    void utils.settings.list.invalidate();
    setSaved(
      preset.baseUrl
        ? `${preset.label} preset applied — ${preset.note ?? 'now pick a model below.'}`
        : 'Provider set to OpenAI (default endpoint).',
    );
  }

  /** Live value of a setting (pending drafts included). */
  function liveValue(key: string): string {
    const s = data.find((item) => item.key === key);
    return drafts[key] !== undefined && drafts[key] !== ''
      ? (drafts[key] as string)
      : (s?.value ?? '');
  }

  /** Render one setting with the shared field component. */
  function renderField(key: string) {
    const s = data.find((item) => item.key === key);
    if (!s) return null;
    return (
      <Field
        key={s.key}
        setting={s}
        disabled={s.def.group !== 'ui' ? !canEditInstance : false}
        draft={drafts[s.key] ?? ''}
        secretDraft={secretDrafts[s.key] ?? ''}
        secretMode={secretMode[s.key] ?? false}
        onChange={(value) => setDrafts((p) => ({ ...p, [s.key]: value }))}
        onSecretChange={(value) =>
          setSecretDrafts((p) => ({ ...p, [s.key]: value }))
        }
        onToggleSecret={() =>
          setSecretMode((p) => ({ ...p, [s.key]: !p[s.key] }))
        }
      />
    );
  }

  /**
   * Render only the keys the server actually returned, in the order given, so a
   * setting removed from the backend does not leave a hole.
   */
  function fields(keys: readonly string[]): ReactNode {
    return <div>{keys.map((key) => renderField(key))}</div>;
  }

  const grouped = useMemo(() => groupSettings(data), [data]);

  /** Sections that render a card rather than only setting rows. */
  const CARD_SECTIONS = useMemo(
    () =>
      new Set<SectionId>([
        'chat',
        'jobs',
        'access',
        'notifications',
        'personalization',
        'appearance',
        ...(packs.length > 0 ? (['appearance'] as SectionId[]) : []),
      ]),
    [packs.length],
  );

  const sections = useMemo(
    () =>
      SECTIONS.map((section) => ({
        section,
        title: t(section.titleKey),
        description: t(section.descriptionKey),
        settings: grouped.get(section.id) ?? [],
      }))
        .filter((entry) => VISIBLE_SECTIONS.includes(entry.section.id))
        // A section with neither rows nor a card has nothing to show (e.g.
        // "Other" when every key is categorised).
        .filter(
          (entry) =>
            entry.settings.length > 0 || CARD_SECTIONS.has(entry.section.id),
        )
        .filter((entry) =>
          sectionMatches(
            entry.section,
            data,
            entry.title,
            entry.description,
            query,
          ),
        ),
    [CARD_SECTIONS, grouped, data, query, t],
  );

  // Rail groups. A group with no surviving section is dropped entirely, so
  // search never leaves an empty heading behind.
  const navGroups: NavGroupBlock[] = NAV_GROUPS.map((group) => ({
    id: group.id,
    title: t(group.labelKey),
    items: sections
      .filter((entry) => entry.section.navGroup === group.id)
      .map((entry) => ({
        id: entry.section.id,
        title: entry.title,
        count: entry.settings.length,
      })),
  })).filter((group) => group.items.length > 0);

  // The narrow-screen chips follow the same grouped order as the rail, so the
  // two navigations never disagree about where a category lives.
  const navItems: NavItem[] = navGroups.flatMap((group) => group.items);

  const searchBox = (
    <div className="relative">
      <SearchIcon />
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('settings.search')}
        aria-label={t('settings.search')}
        className="w-full rounded-lg border border-line bg-surface-hover py-1.5 pe-8 ps-8 text-[12px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-nexus-500"
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery('')}
          aria-label={t('settings.searchClear')}
          className="absolute end-1 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 transition-colors hover:text-zinc-200"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      )}
    </div>
  );

  // A category is a page, not an anchor: selecting one replaces the content
  // and returns to the top, so the rail never leaves half of the previous
  // section above the new one.
  function selectSection(id: SectionId) {
    setActive(id);
    const reduced =
      typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollRef.current?.scrollTo({
      top: 0,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }

  // If the search filters out the current category, follow the first visible
  // one. Render-phase adjustment (the same pattern used for drafts) keeps this
  // out of an effect and avoids a frame with an empty pane.
  const visibleIds = sections.map((entry) => entry.section.id).join(',');
  const [prevVisibleIds, setPrevVisibleIds] = useState(visibleIds);
  if (prevVisibleIds !== visibleIds) {
    setPrevVisibleIds(visibleIds);
    if (
      sections.length > 0 &&
      !sections.some((entry) => entry.section.id === active)
    ) {
      setActive(sections[0]!.section.id);
    }
  }

  const activeSection =
    sections.find((entry) => entry.section.id === active) ?? sections[0];

  const models = modelOptions.data?.models ?? [];
  const chosenModel = models.find((model) => model.id === chatPrefs.model);
  const effortValues = chosenModel?.reasoning?.values ?? [];
  const effectiveEffort = effortValues.includes(chatPrefs.reasoningEffort)
    ? chatPrefs.reasoningEffort
    : (chosenModel?.reasoning?.default ?? effortValues[0] ?? '');

  const secretSetupMissing = data.some(
    (s) => s.def.type === 'secret' && !s.secretConfigured,
  );
  const decryptionFailed = data.filter(
    (s) => s.def.type === 'secret' && s.decryptionFailed,
  );

  if (settings.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-zinc-950">
      <aside className="hidden w-[245px] shrink-0 flex-col border-e border-line/60 bg-zinc-950 lg:flex">
        <div className="shrink-0 space-y-2 px-4 pb-2 pt-3">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-xs text-zinc-500 transition-colors hover:text-zinc-100"
            >
              <IconArrowLeft className="h-3.5 w-3.5 rtl:-scale-x-100" />
              {t('settings.back')}
            </button>
          )}
          {wide ? searchBox : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SettingsNav
            groups={navGroups}
            active={activeSection?.section.id ?? active}
            onSelect={selectSection}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only">{t('settings.title')}</h1>
        <header className="shrink-0 px-5 pt-3 sm:px-6 lg:px-5">
          {onBack && (
            <button
              onClick={onBack}
              className="mb-2 flex items-center gap-2 text-xs text-zinc-500 transition-colors hover:text-zinc-100 lg:hidden"
            >
              <IconArrowLeft className="h-3.5 w-3.5 rtl:-scale-x-100" />
              {t('settings.back')}
            </button>
          )}
          <nav
            aria-label={t('settings.breadcrumb')}
            className="flex h-5 min-w-0 items-center gap-1.5 text-[13px]"
          >
            <span className="shrink-0 text-zinc-500">
              {t('settings.title')}
            </span>
            <span aria-hidden className="text-zinc-600">
              /
            </span>
            <span aria-current="page" className="truncate text-zinc-200">
              {activeSection?.title ?? ''}
            </span>
          </nav>
          {!wide && <div className="mt-2 min-w-0">{searchBox}</div>}
        </header>

        <div className="lg:hidden">
          <div className="mx-auto w-full max-w-[58rem]">
            <SettingsTabs
              items={navItems}
              active={activeSection?.section.id ?? active}
              onSelect={selectSection}
            />
          </div>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[58rem] space-y-8 px-4 pb-24 pt-6 sm:px-6 lg:px-0 lg:pt-10">
            {secretSetupMissing && (
              <div className="rounded-xl border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-xs leading-relaxed text-amber-300">
                <strong>API keys can't be saved from this panel yet:</strong>{' '}
                <code>SETTINGS_SECRET</code> is missing from your{' '}
                <code>.env</code> file. Keys set as environment variables still
                work, but keys entered here are encrypted with{' '}
                <code>SETTINGS_SECRET</code> (AES-256-GCM) before storage — add
                a random string to <code>.env</code> (e.g.{' '}
                <code>openssl rand -hex 32</code>) and restart the backend.
              </div>
            )}

            {decryptionFailed.length > 0 && (
              <div className="rounded-xl border border-red-800/60 bg-red-950/30 px-4 py-3 text-xs leading-relaxed text-red-300">
                <strong>Stored keys can't be decrypted.</strong> The values for{' '}
                {decryptionFailed.map((s) => s.def.label).join(', ')} were
                encrypted with a different <code>SETTINGS_SECRET</code> than the
                one currently configured. Re-enter each key (or restore the
                original secret) — until then, requests fall back to the
                environment/default value.
              </div>
            )}

            {sections.length === 0 && (
              <SettingsCard>
                <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
                  <p className="text-sm text-zinc-300">
                    {t('settings.noResults', { query })}
                  </p>
                  <button
                    onClick={() => setQuery('')}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs text-zinc-400 hover:bg-surface-hover"
                  >
                    {t('settings.searchClear')}
                  </button>
                </div>
              </SettingsCard>
            )}

            {sections
              .filter((entry) => entry.section.id === activeSection?.section.id)
              .map(({ section, title, description, settings: rows }) => (
                <SettingsSection
                  key={section.id}
                  id={section.id}
                  title={title}
                  description={description}
                  scope={section.scope}
                  readOnly={section.scope === 'instance' && !canEditInstance}
                  aside={
                    section.id === 'models' ? (
                      <button
                        onClick={() => testOpenAI.mutate()}
                        disabled={testOpenAI.isPending}
                        className="rounded-lg border border-line px-3 py-1.5 text-xs text-zinc-400 transition-colors hover:bg-surface-hover disabled:opacity-40"
                      >
                        {testOpenAI.isPending
                          ? t('settings.testing')
                          : 'Test chat + embeddings'}
                      </button>
                    ) : undefined
                  }
                >
                  {section.id === 'chat' && (
                    <>
                      <div>
                        <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                          <div className="min-w-0">
                            <p className="text-xs text-zinc-200">
                              Default model
                            </p>
                            <p className="-mt-0.5 text-[11px] leading-[1.45] text-zinc-500">
                              Used on Home, in every new chat and anywhere you
                              ask until you choose another. A saved conversation
                              keeps its own choice.
                            </p>
                          </div>
                          <select
                            aria-label="Default model"
                            value={chatPrefs.model}
                            onChange={(event) => {
                              const nextModel = event.target.value;
                              const reasoning = models.find(
                                (model) => model.id === nextModel,
                              )?.reasoning;
                              setChatPreferences({
                                model: nextModel,
                                reasoningEffort:
                                  reasoning?.default ??
                                  reasoning?.values[0] ??
                                  '',
                              });
                            }}
                            className="w-full max-w-[18rem] rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-nexus-500 sm:w-[260px] sm:shrink-0"
                          >
                            <option value="">Instance default</option>
                            {chatPrefs.model &&
                              !models.some(
                                (model) => model.id === chatPrefs.model,
                              ) && (
                                <option value={chatPrefs.model}>
                                  {chatPrefs.model}
                                </option>
                              )}
                            {models.map((model) => (
                              <option key={model.id} value={model.id}>
                                {model.label ?? model.id}
                              </option>
                            ))}
                          </select>
                        </div>

                        {effortValues.length > 0 && (
                          <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                            <div className="min-w-0">
                              <p className="text-xs text-zinc-200">
                                Thinking effort
                              </p>
                              <p className="-mt-0.5 text-[11px] leading-[1.45] text-zinc-500">
                                How long this model may think before answering.
                                Only models whose provider declares reasoning
                                support show this control.
                              </p>
                            </div>
                            <select
                              aria-label="Thinking effort"
                              value={effectiveEffort}
                              onChange={(event) =>
                                setChatPreferences({
                                  reasoningEffort: event.target.value,
                                })
                              }
                              className="w-full max-w-[18rem] rounded-lg border border-line bg-surface-hover px-2.5 py-1.5 text-xs capitalize text-zinc-200 outline-none focus:border-nexus-500 sm:w-[260px] sm:shrink-0"
                            >
                              {effortValues.map((value) => (
                                <option key={value} value={value}>
                                  {value}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <SettingsCard
                        title="Reply style"
                        description="Applies to new conversations unless the conversation overrides it."
                      >
                        {fields(['chat.persona', 'chat.followUps'])}
                      </SettingsCard>

                      <SettingsCard
                        title="Attachments"
                        description="Pictures, files and web pages travel with the question."
                      >
                        <div className="py-3 text-[11px] leading-[1.45] text-zinc-500">
                          In a topic chat, the paperclip adds a file or web page
                          to the topic, the image button attaches up to four
                          library images for vision-capable models, and the
                          microphone turns speech into the question.
                        </div>
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'models' && (
                    <>
                      <SettingsCard
                        title="Connections"
                        description="What answers questions, what indexes sources, and what reads images or speech. Each connection is probed on its own, so a failure names the capability."
                      >
                        <ConnectionsPanel
                          onManage={selectSection}
                          canProbe={canEditInstance}
                        />
                      </SettingsCard>

                      <ProviderPane
                        title="Text model — answers your questions"
                        description="Chat with your documents over WebSocket streams. Pick a preset for the endpoint (or type any OpenAI-compatible endpoint) and choose the model."
                        presets={CHAT_PRESETS}
                        activeBaseUrl={liveValue('openai.baseUrl')}
                        onApplyPreset={(preset) =>
                          void applyPreset('openai.baseUrl', preset)
                        }
                        pending={saving}
                      >
                        {renderField('openai.baseUrl')}
                        {renderField('openai.apiKey')}
                        {renderField('openai.model')}
                        <div className="border-t border-line px-5 py-4">
                          <ModelPickerRow
                            label="Fetch models from this endpoint"
                            onFetch={() => listModels.mutate()}
                            pending={listModels.isPending}
                            result={listModels.data}
                            activeModel={liveValue('openai.model')}
                            onPick={(model) =>
                              void pickModel('openai.model', model)
                            }
                          />
                        </div>
                      </ProviderPane>

                      <ProviderPane
                        title="Embeddings — makes your documents searchable"
                        description="Indexes documents and encodes each question so retrieval can find the right passages. OpenCode Zen/Go serve embeddings from a different base URL than chat — the presets fill it in."
                        presets={EMBEDDING_PRESETS}
                        activeBaseUrl={liveValue('openai.embeddingBaseUrl')}
                        onApplyPreset={(preset) =>
                          void applyPreset('openai.embeddingBaseUrl', preset)
                        }
                        pending={saving}
                      >
                        {renderField('openai.embeddingBaseUrl')}
                        {renderField('openai.embeddingApiKey')}
                        {renderField('openai.embeddingModel')}
                        <div className="border-t border-line px-5 py-4">
                          <ModelPickerRow
                            label="Fetch models from this endpoint"
                            onFetch={() => listEmbeddingModels.mutate()}
                            pending={listEmbeddingModels.isPending}
                            result={listEmbeddingModels.data}
                            activeModel={liveValue('openai.embeddingModel')}
                            onPick={(model) =>
                              void pickModel('openai.embeddingModel', model)
                            }
                          />
                        </div>
                        {renderField('embedding.dimensions')}
                      </ProviderPane>

                      <SettingsCard
                        title="Helper models"
                        description="Optional cheaper models for retrieval helper calls. Leave empty to reuse the chat model."
                      >
                        {fields(['job.queryRewrite.model', 'job.rerank.model'])}
                      </SettingsCard>

                      <SettingsCard title="Answer style">
                        {fields(['openai.temperature'])}
                      </SettingsCard>

                      <p className="px-1 text-[11px] leading-relaxed text-zinc-600">
                        API keys are encrypted at rest (AES-256-GCM) and never
                        shown in full — only a masked preview. Keys provided by
                        the environment carry an “env” badge.
                        {permissions.data?.secretsKeyFromFile ? (
                          <>
                            {' '}
                            This instance generated its own encryption key (
                            <code>.settings-secret</code> beside the uploads);
                            set <code>SETTINGS_SECRET</code> to manage it
                            yourself, and keep that file with your data.
                          </>
                        ) : (
                          <>
                            {' '}
                            The key comes from <code>SETTINGS_SECRET</code>.
                          </>
                        )}
                      </p>
                    </>
                  )}

                  {section.id === 'retrieval' && (
                    <SettingsCard
                      title="Retrieval evaluation"
                      description="Golden questions with the documents a correct answer must cite. A run retrieves through the same pipeline chat uses and reports Recall@k, MRR and nDCG, so a chunking or ranking change is a comparison rather than an opinion."
                    >
                      <EvaluationCard />
                    </SettingsCard>
                  )}

                  {section.id === 'retrieval' && (
                    <>
                      <SettingsCard
                        title="How documents are split"
                        description="Chunking decides what a citation can point at. Re-index after changing it."
                      >
                        {fields(['rag.chunkSize', 'rag.chunkOverlap'])}
                      </SettingsCard>
                      <SettingsCard
                        title="What one answer retrieves"
                        description="Candidates fetched, how often they are cleaned up, and the context budget handed to the model."
                      >
                        {fields([
                          'rag.topK',
                          'rag.profile',
                          'rag.minScore',
                          'rag.maxContextTokens',
                        ])}
                      </SettingsCard>
                      <SettingsCard
                        title="Hybrid ranking"
                        description="Vector similarity and keyword matching are fused; these weights decide which side wins a tie."
                      >
                        {fields(['rag.similarityWeight', 'rag.keywordWeight'])}
                      </SettingsCard>
                      <SettingsCard
                        title="Query refinement"
                        description="Extra model calls that make follow-up questions and borderline candidates easier to match."
                      >
                        {fields([
                          'rag.queryRewrite',
                          'rag.rerank',
                          'retrieval.language',
                        ])}
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'tutor' && (
                    <SettingsCard
                      title="Proactive study prompts"
                      description="The worker recalculates your plan on a schedule and may put a quiet suggestion in the bell and on Home when a plan is ready. Respects quiet hours, the local-day cap, a two-hour cooldown and Not now pauses; never a modal and never an auto-started session."
                    >
                      <ProactiveCard />
                    </SettingsCard>
                  )}

                  {section.id === 'tutor' && (
                    <SettingsCard
                      title="Study rhythm"
                      description="Daily review goal and whether one missed day inside a streak run is bridged once."
                    >
                      {fields(['study.dailyGoal', 'study.streakGrace'])}
                    </SettingsCard>
                  )}

                  {section.id === 'tutor' && (
                    <SettingsCard
                      title="Prompt library"
                      description="Saved instructions that appear as / commands in the composer. Use {{variable}} where the composer should ask you for a value."
                    >
                      <PromptLibraryCard />
                    </SettingsCard>
                  )}

                  {section.id === 'tutor' && (
                    <SettingsCard
                      title="Persona and prompt"
                      description="Applies to new conversations. The system prompt is prepended to every grounded answer."
                    >
                      {fields(['chat.persona', 'prompt.system'])}
                    </SettingsCard>
                  )}

                  {section.id === 'vision' && (
                    <>
                      <SettingsCard
                        title="Image understanding"
                        description="Describes uploaded images so they become searchable passages."
                      >
                        {fields([
                          'vision.enabled',
                          'vision.model',
                          'vision.baseUrl',
                          'vision.apiKey',
                        ])}
                      </SettingsCard>
                      <SettingsCard
                        title="Scanned documents (OCR)"
                        description="Text layer extraction for screenshots, scans and photos without selectable text."
                      >
                        {fields([
                          'vision.ocrEnabled',
                          'vision.ocrLanguages',
                          'vision.maxImageMb',
                        ])}
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'voice' && (
                    <>
                      <SettingsCard
                        title="Dictation — speech to text"
                        description="The microphone in chat, the voice tutor and language drills all use this engine."
                      >
                        {fields([
                          'voice.sttMode',
                          'voice.sttModel',
                          'voice.sttBaseUrl',
                          'voice.sttApiKey',
                          'voice.sttLanguage',
                          'voice.autoSend',
                        ])}
                      </SettingsCard>
                      <SettingsCard
                        title="Read aloud — text to speech"
                        description="Used by the read-aloud player and the voice tutor's replies."
                      >
                        {fields([
                          'voice.ttsProvider',
                          'voice.ttsModel',
                          'voice.ttsVoice',
                          'voice.ttsSpeed',
                          'voice.ttsBaseUrl',
                          'voice.ttsApiKey',
                        ])}
                      </SettingsCard>
                      <SettingsCard
                        title="Corrections and audio retention"
                        description="How the tutor corrects spoken answers, and how long recordings stay on disk."
                      >
                        {fields([
                          'voice.correctionPolicy',
                          'voice.retentionDays',
                          'voice.maxStorageMb',
                        ])}
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'language' && (
                    <SettingsCard
                      title="What you are learning"
                      description="Drives vocabulary translation, dictation and the CEFR estimate."
                    >
                      {fields([
                        'language.target',
                        'language.native',
                        'language.level',
                      ])}
                    </SettingsCard>
                  )}

                  {section.id === 'files' && (
                    <>
                      <SettingsCard
                        title="Uploads, quota and trash"
                        description="Limits applied to new uploads and to everything already stored."
                      >
                        {fields([
                          'server.maxUploadMb',
                          'storage.quotaMb',
                          'storage.trashDays',
                        ])}
                      </SettingsCard>
                      <SettingsCard title="Current usage">
                        <StorageCard />
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'jobs' && (
                    <SettingsCard title="Indexing queue">
                      <JobsCard />
                    </SettingsCard>
                  )}

                  {section.id === 'access' && (
                    <>
                      {canEditInstance && (
                        <SettingsCard
                          title="Collaboration"
                          description="Off by default, so Nexus stays a single-person workspace until you decide otherwise. Turning it off again closes every one of these at once."
                        >
                          {fields(['features.sharing'])}
                        </SettingsCard>
                      )}
                      <SettingsCard
                        title="Your sessions"
                        description="Where this account is signed in. Ending a session takes effect on its next request; the token itself is never shown."
                      >
                        <SessionsCard />
                      </SettingsCard>

                      {canEditInstance && (
                        <SettingsCard
                          title="Accounts"
                          description="People with an account on this instance and how many sessions each has. Signing out everywhere does not disable the account."
                        >
                          <AccountsCard />
                        </SettingsCard>
                      )}

                      <SettingsCard title="API keys">
                        <ApiKeysCard />
                      </SettingsCard>
                      <SettingsCard
                        title="Session lifetime (instance)"
                        description="How long a newly signed-in browser stays signed in. Changing it does not shorten sessions that already exist."
                      >
                        {fields(['auth.sessionTtlDays'])}
                      </SettingsCard>
                      <SettingsCard
                        title="Webhooks"
                        description="Outbound notifications when indexing finishes."
                      >
                        <WebhooksCard />
                      </SettingsCard>
                      <SettingsCard
                        title="Automations"
                        description="Rules that run inside a topic: append to a note or POST a signed body when something happens."
                      >
                        <AutomationsCard />
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'notifications' && (
                    <>
                      <SettingsCard
                        title="In-app notifications"
                        description="What lands in the bell in the sidebar: comments on your topics, sources that fail to index, and membership changes."
                      >
                        <div className="space-y-2 px-5 py-4 text-[12px] leading-relaxed text-zinc-500">
                          <p>
                            Notifications are kept per account. Opening the bell
                            lists them without marking anything read — open an
                            item or choose “Mark all read”. Nothing is sent
                            outside this instance unless a digest is enabled
                            below.
                          </p>
                          <p>
                            A source that fails to index also shows up in{' '}
                            <button
                              type="button"
                              onClick={() => selectSection('jobs')}
                              className="text-nexus-300 underline underline-offset-2 hover:text-nexus-200"
                            >
                              Background jobs
                            </button>
                            , where it can be retried or dropped.
                          </p>
                        </div>
                      </SettingsCard>
                      <SettingsCard
                        title="Email digests"
                        description="A periodic email listing what is still unread. Off by default; nothing is sent when there is nothing new."
                      >
                        <DigestCard />
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'usage' && (
                    <>
                      <SettingsCard>
                        <UsageCard />
                      </SettingsCard>
                      <SettingsCard
                        title="Daily budgets"
                        description="Safety ceilings per account per UTC day for paid actions. 0 turns a limit off; usage is still counted locally."
                      >
                        {fields([
                          'usage.modelCallsPerDay',
                          'usage.researchProposalsPerDay',
                        ])}
                        <BudgetUsageLine />
                      </SettingsCard>
                      <SettingsCard
                        title={t('settings.usagePrices.title')}
                        description={t('settings.usagePrices.hint')}
                      >
                        {fields([
                          'usage.pricePromptPer1k',
                          'usage.priceCompletionPer1k',
                        ])}
                      </SettingsCard>
                    </>
                  )}

                  {section.id === 'branding' && (
                    <SettingsCard>{fields(['ui.appName'])}</SettingsCard>
                  )}

                  {section.id === 'personalization' && <MemoryCard />}

                  {section.id === 'appearance' && (
                    <>
                      <div>
                        <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                          <div className="min-w-0">
                            <p className="text-xs text-zinc-200">
                              {t('settings.theme.title')}
                            </p>
                            <p className="-mt-0.5 text-[11px] leading-[1.45] text-zinc-500">
                              {t('settings.theme.hint')}
                            </p>
                          </div>
                          <div
                            role="group"
                            aria-label={t('settings.theme.title')}
                            className="flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-hover p-0.5"
                          >
                            {(
                              ['system', 'light', 'dark'] as ThemePreference[]
                            ).map((option) => (
                              <button
                                key={option}
                                onClick={() => setTheme(option)}
                                aria-pressed={theme === option}
                                className={`rounded-md px-2.5 py-1 text-[11px] capitalize transition-colors ${
                                  theme === option
                                    ? 'bg-surface text-zinc-100 shadow-sm'
                                    : 'text-zinc-500 hover:text-zinc-200'
                                }`}
                              >
                                {t(`settings.theme.${option}`)}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                          <div className="min-w-0">
                            <p className="text-xs text-zinc-200">
                              Accent colour
                            </p>
                            <p className="-mt-0.5 text-[11px] leading-[1.45] text-zinc-500">
                              The primary colour for actions, links and the
                              active state. Applies to this device.
                            </p>
                          </div>
                          <div
                            role="group"
                            aria-label="Accent colour"
                            className="flex shrink-0 flex-wrap items-center justify-end gap-1"
                          >
                            {ACCENT_OPTIONS.map((option) => (
                              <button
                                key={option.id}
                                type="button"
                                onClick={() =>
                                  setAppearanceState(
                                    setAppearance({ accent: option.id }),
                                  )
                                }
                                aria-pressed={appearance.accent === option.id}
                                title={option.label}
                                aria-label={option.label}
                                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                                  appearance.accent === option.id
                                    ? 'bg-surface-hover ring-1 ring-line'
                                    : 'hover:bg-surface-hover'
                                }`}
                              >
                                <span
                                  aria-hidden
                                  className="h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-black/10"
                                  style={{ backgroundColor: option.swatch }}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <SettingsCard
                        title="Reading comfort"
                        description="Applies to this device. Text size, reading width, message spacing and motion are independent, so a phone and a wide monitor can each be comfortable."
                      >
                        <div>
                          {(
                            [
                              {
                                key: 'font' as const,
                                label: 'Text size',
                                options: [
                                  ['small', 'Small'],
                                  ['default', 'Default'],
                                  ['large', 'Large'],
                                ],
                              },
                              {
                                key: 'width' as const,
                                label: 'Reading width',
                                options: [
                                  ['narrow', 'Narrow'],
                                  ['comfortable', 'Comfortable'],
                                  ['wide', 'Wide'],
                                ],
                              },
                              {
                                key: 'density' as const,
                                label: 'Message spacing',
                                options: [
                                  ['compact', 'Compact'],
                                  ['comfortable', 'Comfortable'],
                                ],
                              },
                              {
                                key: 'motion' as const,
                                label: 'Motion',
                                options: [
                                  ['full', 'Full'],
                                  ['reduced', 'Reduced'],
                                ],
                              },
                            ] as const
                          ).map((row) => (
                            <div
                              key={row.key}
                              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                            >
                              <span className="text-xs text-zinc-400">
                                {row.label}
                              </span>
                              <div
                                role="group"
                                aria-label={row.label}
                                className="flex items-center gap-0.5 rounded-lg bg-surface-hover p-0.5"
                              >
                                {row.options.map(([value, label]) => (
                                  <button
                                    key={value}
                                    type="button"
                                    aria-pressed={
                                      appearance[row.key] ===
                                      (value as Appearance[typeof row.key])
                                    }
                                    onClick={() =>
                                      setAppearanceState(
                                        setAppearance({
                                          [row.key]:
                                            value as Appearance[typeof row.key],
                                        }),
                                      )
                                    }
                                    className={`rounded-md px-2.5 py-1 text-[11px] transition-colors ${
                                      appearance[row.key] ===
                                      (value as Appearance[typeof row.key])
                                        ? 'bg-surface text-zinc-100 shadow-sm'
                                        : 'text-zinc-500 hover:text-zinc-200'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                          <div className="flex justify-end py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAppearanceState(
                                  setAppearance(DEFAULT_APPEARANCE),
                                )
                              }
                              className="text-[11px] text-zinc-500 underline underline-offset-2 hover:text-zinc-300"
                            >
                              Reset appearance
                            </button>
                          </div>
                        </div>
                      </SettingsCard>

                      <SettingsCard
                        title={t('settings.shortcuts.title')}
                        description={t('settings.shortcuts.hint')}
                      >
                        <ul>
                          {SHORTCUTS.map((shortcut) => (
                            <li
                              key={shortcut.id}
                              className="flex items-center justify-between gap-3 py-1.5"
                            >
                              <span className="text-xs text-zinc-400">
                                {t(shortcut.labelKey)}
                              </span>
                              <span
                                className="flex items-center gap-1"
                                dir="ltr"
                              >
                                {shortcut.keys.map((key) => (
                                  <kbd
                                    key={key}
                                    className="rounded border border-line bg-surface-hover px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                                  >
                                    {key === 'mod' ? modifierLabel() : key}
                                  </kbd>
                                ))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </SettingsCard>

                      <AnswerAlertsCard />

                      {packs.length > 0 && (
                        <SettingsCard
                          title={t('settings.languageCard')}
                          description={t('settings.languageCardHint')}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                            <p className="text-[11px] leading-relaxed text-zinc-500">
                              {packs.map((pack) => pack.name).join(' · ')}
                            </p>
                            <LocaleToggle />
                          </div>
                        </SettingsCard>
                      )}
                    </>
                  )}

                  {section.id === 'other' && (
                    <SettingsCard>
                      {fields(rows.map((s) => s.key))}
                    </SettingsCard>
                  )}
                </SettingsSection>
              ))}
          </div>
        </div>
      </div>

      {/* Quiet floating action bar: Save stays in the bottom-right corner in
          every section, like a document action rather than a toolbar. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end gap-1.5 px-3 pb-3 sm:px-4 sm:pb-4">
        {(error || saved) && (
          <p
            role="status"
            className={`pointer-events-auto max-w-sm rounded-lg px-3 py-1.5 text-[11px] shadow-float ${
              error
                ? 'bg-red-950/95 text-red-300 ring-1 ring-red-900/60'
                : 'bg-surface text-emerald-300 ring-1 ring-line'
            }`}
          >
            {error ?? saved}
          </p>
        )}
        <div className="pointer-events-auto flex items-center gap-1">
          {dirtyCount > 0 && (
            <span className="me-1 text-[11px] text-zinc-500">
              {t('settings.unsaved', { count: dirtyCount })}
            </span>
          )}
          <button
            onClick={() => {
              if (resetArmed) void resetAll();
              else setResetArmed(true);
            }}
            disabled={saving}
            aria-label={t('settings.reset')}
            title={t('settings.reset')}
            className={`flex h-8 items-center justify-center rounded-lg text-xs transition-colors disabled:opacity-40 ${
              resetArmed
                ? 'bg-red-950/40 px-2.5 text-red-300 hover:bg-red-950/60'
                : 'w-8 text-zinc-500 hover:bg-surface-hover hover:text-zinc-100'
            }`}
          >
            {resetArmed ? (
              t('settings.resetConfirm')
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M4 4v5h5" />
                <path d="M5.5 15a7 7 0 1 0 .8-7.7L4 9" />
              </svg>
            )}
          </button>
          <button
            onClick={() => void saveAll()}
            disabled={saving || dirtyCount === 0 || !canEditInstance}
            aria-label={t('settings.save')}
            className="h-8 rounded-lg bg-zinc-100 px-3 text-xs font-medium text-zinc-950 transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {saving ? t('settings.saving') : t('settings.saveShort')}
          </button>
        </div>
      </div>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
      aria-hidden
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

interface ProviderPaneProps {
  title: string;
  description: string;
  presets: readonly ProviderPreset[];
  activeBaseUrl: string;
  onApplyPreset: (preset: ProviderPreset) => void;
  pending?: boolean;
  children: ReactNode;
}

/** One role-specific provider card (chat or embeddings). */
function ProviderPane({
  title,
  description,
  presets,
  activeBaseUrl,
  onApplyPreset,
  pending,
  children,
}: ProviderPaneProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="px-5 py-4">
        <h3 className="text-xs font-semibold text-zinc-200">{title}</h3>
        <p dir="auto" className="mt-1 text-xs text-zinc-500">
          {description}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((preset) => {
            const active = preset.baseUrl === activeBaseUrl;
            return (
              <button
                key={preset.id}
                onClick={() => onApplyPreset(preset)}
                disabled={pending}
                title={preset.note}
                className={`rounded-lg border px-3 py-1.5 text-xs transition-colors disabled:opacity-40 ${
                  active
                    ? 'border-nexus-500 bg-nexus-600/20 text-nexus-300'
                    : 'border-line text-zinc-300 hover:border-nexus-500 hover:text-nexus-300'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-zinc-600">
          Presets fill in the endpoint (and a separate embedding endpoint where
          the provider needs one) — or type any OpenAI-compatible endpoint
          below. Click a fetched model to select it.
        </p>
      </div>
      <div className="divide-y divide-line border-t border-line">
        {children}
      </div>
    </div>
  );
}

interface ModelPickerRowProps {
  label: string;
  onFetch: () => void;
  pending: boolean;
  result?: { models: string[]; error: string | null };
  activeModel?: string;
  onPick: (model: string) => void;
}

/** Fetch button + status + clickable model-name chips for one provider. */
function ModelPickerRow({
  label,
  onFetch,
  pending,
  result,
  activeModel,
  onPick,
}: ModelPickerRowProps) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <button
          onClick={onFetch}
          disabled={pending}
          className="rounded-lg border border-line px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:bg-surface-hover disabled:opacity-40"
        >
          {pending ? 'Fetching...' : label}
        </button>
        {result && !result.error && (
          <span className="text-xs text-emerald-400">
            {result.models.length} models found
          </span>
        )}
        {result?.error && (
          <span className="text-xs text-red-400">{result.error}</span>
        )}
      </div>
      {result && !result.error && result.models.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] text-zinc-500">
            {result.models.length} models found — click one to select it
          </p>
          <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
            {result.models.map((model) => {
              const active = activeModel !== '' && activeModel === model;
              return (
                <button
                  key={model}
                  onClick={() => onPick(model)}
                  className={`rounded px-2 py-1 font-mono text-[11px] transition-colors ${
                    active
                      ? 'bg-nexus-600/40 text-nexus-200'
                      : 'bg-surface-hover text-zinc-300 hover:bg-nexus-600/30'
                  }`}
                >
                  {model}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface FieldProps {
  setting: {
    key: string;
    value: string;
    displayValue: string;
    source: 'ui' | 'env';
    decryptionFailed: boolean;
    def: {
      label: string;
      description: string;
      type: string;
      min?: number;
      max?: number;
      step?: number;
      options?: string[];
      placeholder?: string;
    };
  };
  draft: string;
  secretDraft: string;
  secretMode: boolean;
  /** Instance settings are owner-only; a member sees them read-only. */
  disabled?: boolean;
  onChange: (value: string) => void;
  onSecretChange: (value: string) => void;
  onToggleSecret: () => void;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-line bg-surface-hover px-2.5 py-1 text-xs text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-nexus-500';

/** Label + "env" provenance badge, shared by every control type. */
function FieldLabel({ setting }: { setting: FieldProps['setting'] }) {
  return (
    <>
      <p
        dir="auto"
        className="flex items-center gap-2 text-xs font-normal text-zinc-200"
      >
        {setting.def.label}
        {setting.source === 'env' && (
          <span className="rounded bg-surface-hover px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-zinc-500">
            env
          </span>
        )}
      </p>
      <p
        dir="auto"
        className="-mt-0.5 text-[11px] leading-[1.45] text-zinc-500"
      >
        {setting.def.description}
      </p>
    </>
  );
}

/** On/off switch — a checkbox reads as a form control, a switch reads as a setting. */
function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${
        checked ? 'bg-nexus-600' : 'bg-line'
      }`}
    >
      <span
        className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${
          checked ? 'start-[19px]' : 'start-[3px]'
        }`}
      />
    </button>
  );
}

/**
 * One setting. Label and explanation on the left, control on the right — the
 * shape settings pages converge on, because the eye scans a column of labels
 * instead of a column of inputs. Textareas get the full width underneath.
 */
function Field({
  setting,
  draft,
  secretDraft,
  secretMode,
  disabled = false,
  onChange,
  onSecretChange,
  onToggleSecret,
}: FieldProps) {
  const { def } = setting;
  const value = draft === '' ? setting.value : draft;

  if (def.type === 'secret') {
    return (
      <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <FieldLabel setting={setting} />
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:w-[260px] sm:shrink-0">
          {secretMode ? (
            <>
              <input
                type="password"
                value={secretDraft}
                onChange={(event) => onSecretChange(event.target.value)}
                placeholder={setting.displayValue || 'New value'}
                autoFocus
                disabled={disabled}
                className={INPUT_CLASS}
              />
              <button
                onClick={onToggleSecret}
                className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover"
              >
                Done
              </button>
            </>
          ) : (
            <>
              <p
                className={`min-w-0 flex-1 truncate font-mono text-[12px] ${
                  setting.decryptionFailed ? 'text-red-400' : 'text-zinc-400'
                }`}
              >
                {setting.decryptionFailed
                  ? 'cannot decrypt — re-enter'
                  : setting.displayValue || 'unset'}
              </p>
              {/*
               * Always offer an input. Gating this on an existing value made an
               * unset key literally unsettable from the UI: the row said "unset"
               * and offered no control, so the only way to add a provider key was
               * to edit the environment — which is the opposite of the settings
               * page doing its job.
               */}
              <button
                onClick={onToggleSecret}
                disabled={disabled}
                className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover disabled:opacity-40"
              >
                {setting.decryptionFailed
                  ? 'Re-enter'
                  : setting.displayValue
                    ? 'Change'
                    : 'Set'}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (def.type === 'textarea') {
    return (
      <div className="py-3">
        <FieldLabel setting={setting} />
        <textarea
          value={draft}
          disabled={disabled}
          placeholder={setting.value || 'Built-in default prompt'}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          className={`${INPUT_CLASS} mt-2 max-w-2xl`}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
      <div className="min-w-0">
        <FieldLabel setting={setting} />
      </div>
      <div className="sm:w-[260px] sm:shrink-0">
        {def.type === 'slider' ? (
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              aria-label={def.label}
              disabled={disabled}
              min={def.min}
              max={def.max}
              step={def.step ?? 1}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className="min-w-0 flex-1 accent-nexus-600"
            />
            <input
              type="number"
              aria-label={`${def.label} (number)`}
              disabled={disabled}
              min={def.min}
              max={def.max}
              step={def.step ?? 1}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              className={`${INPUT_CLASS} w-16 text-end`}
            />
          </div>
        ) : def.type === 'select' ? (
          <select
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            className={INPUT_CLASS}
          >
            {(def.options ?? []).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ) : def.type === 'boolean' ? (
          <div className="flex sm:justify-end">
            <Switch
              disabled={disabled}
              checked={value === 'true'}
              onChange={(next) => onChange(next ? 'true' : 'false')}
              label={def.label}
            />
          </div>
        ) : (
          <input
            type={
              def.type === 'number' || def.type === 'slider' ? 'number' : 'text'
            }
            min={def.min}
            max={def.max}
            value={draft}
            placeholder={def.placeholder ?? setting.value}
            onChange={(event) => onChange(event.target.value)}
            className={INPUT_CLASS}
          />
        )}
      </div>
    </div>
  );
}
