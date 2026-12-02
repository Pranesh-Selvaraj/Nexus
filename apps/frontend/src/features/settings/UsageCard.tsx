import { useMemo } from 'react';

import { useTranslation } from '../../i18n';
import { trpc } from '../../platform/trpc';
import { toIsoDate } from '../study/calendar-grid';

/**
 * Usage and estimated spend (issue #83).
 *
 * The numbers are what the provider reported on each answer — a provider that
 * omits usage produces zero rather than a guess — and cost appears only when the
 * operator has entered prices below. Nexus does not ship a price table: an
 * out-of-date price per model would be a wrong number presented as fact.
 */
export function UsageCard() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? 'en';
  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return 'UTC';
    }
  }, []);

  const now = useMemo(() => new Date(), []);
  const from = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const to = toIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const usage = trpc.usage.summary.useQuery({ from, to, timeZone });
  const permissions = trpc.settings.permissions.useQuery(undefined);
  const byUser = trpc.usage.byUser.useQuery(
    { from, to, timeZone },
    { enabled: permissions.data?.canEditInstance === true },
  );

  const data = usage.data;
  const number = new Intl.NumberFormat(locale);
  const peak = Math.max(1, ...(data?.days ?? []).map((day) => day.totalTokens));

  return (
    <div className="space-y-4 p-5">
      <p className="text-[11px] leading-relaxed text-zinc-500">
        {t('settings.usage.scope', { from, to })}
      </p>

      {data && data.api && data.api.calls > 0 && (
        <p className="rounded-lg border border-line bg-surface-hover/40 px-3 py-2 text-[11px] leading-relaxed text-zinc-400">
          <strong className="font-medium text-zinc-300">API:</strong>{' '}
          {data.api.calls} call{data.api.calls === 1 ? '' : 's'} ·{' '}
          {number.format(data.api.totalTokens)} tokens
          {data.api.costUsd == null
            ? ''
            : ` · $${data.api.costUsd.toFixed(2)}`}{' '}
          <span className="text-zinc-500">
            (integrations are not stored as conversations, but their tokens are
            counted here)
          </span>
        </p>
      )}

      {permissions.data?.canEditInstance && (
        <div>
          <p className="text-[11px] font-medium text-zinc-300">By account</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">
            Answers are attributed to the account that asked. Turns stored
            before attribution existed appear as “unattributed” rather than
            being guessed at.
          </p>
          <table className="mt-2 w-full text-[11px]">
            <thead>
              <tr className="text-start text-[10px] uppercase tracking-wider text-zinc-500">
                <th className="py-1 text-start font-medium">Account</th>
                <th className="py-1 text-end font-medium">Answers</th>
                <th className="py-1 text-end font-medium">Tokens</th>
                <th className="py-1 text-end font-medium">Cost</th>
                <th className="py-1 text-end font-medium">Topics</th>
                <th className="py-1 text-end font-medium">API</th>
                <th className="py-1 text-end font-medium">Last active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(byUser.data ?? []).map((row) => (
                <tr key={row.userId ?? 'unattributed'}>
                  <td className="max-w-[14rem] truncate py-1.5 text-zinc-300">
                    {row.email ?? 'unattributed'}
                    {row.name ? ` · ${row.name}` : ''}
                  </td>
                  <td className="py-1.5 text-end tabular-nums text-zinc-400">
                    {number.format(row.answers)}
                  </td>
                  <td className="py-1.5 text-end tabular-nums text-zinc-400">
                    {number.format(row.totalTokens)}
                  </td>
                  <td className="py-1.5 text-end tabular-nums text-zinc-400">
                    {row.costUsd == null ? '—' : `$${row.costUsd.toFixed(2)}`}
                  </td>
                  <td className="py-1.5 text-end tabular-nums text-zinc-400">
                    {number.format(row.topics)}
                  </td>
                  <td className="py-1.5 text-end tabular-nums text-zinc-400">
                    {row.apiCalls === 0
                      ? '—'
                      : `${number.format(row.apiCalls)} · ${number.format(row.apiTokens)}`}
                  </td>
                  <td className="py-1.5 text-end text-zinc-500">
                    {row.lastActiveAt
                      ? new Date(row.lastActiveAt).toLocaleDateString()
                      : '—'}
                  </td>
                </tr>
              ))}
              {(byUser.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="py-3 text-zinc-500">
                    No answers with reported tokens in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {usage.isLoading && (
        <p className="text-[11px] text-zinc-600">{t('common.loading')}</p>
      )}

      {data && (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              {
                label: t('settings.usage.answers'),
                value: number.format(data.answers),
              },
              {
                label: t('settings.usage.promptTokens'),
                value: number.format(data.promptTokens),
              },
              {
                label: t('settings.usage.completionTokens'),
                value: number.format(data.completionTokens),
              },
              {
                label: t('settings.usage.cost'),
                value:
                  data.costUsd === null ? '—' : `$${data.costUsd.toFixed(2)}`,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-line bg-surface px-3 py-2"
              >
                <dt className="text-[10px] uppercase tracking-wider text-zinc-500">
                  {stat.label}
                </dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-zinc-100">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>

          {data.costUsd === null && (
            <p className="text-[10px] text-zinc-600">
              {t('settings.usage.noPrice')}
            </p>
          )}

          {data.days.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {t('settings.usage.perDay')}
              </p>
              <div className="mt-2 flex h-16 items-end gap-1">
                {data.days.map((day) => (
                  <div
                    key={day.date}
                    title={`${day.date}: ${number.format(day.totalTokens)} tokens`}
                    className="w-full max-w-6 rounded-t bg-nexus-600/70"
                    style={{
                      height: `${Math.max(4, (day.totalTokens / peak) * 100)}%`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {data.topics.length > 0 ? (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {t('settings.usage.byTopic')}
              </p>
              <ul className="mt-2 divide-y divide-line">
                {data.topics.map((topic) => (
                  <li
                    key={topic.workspaceId}
                    className="flex items-center justify-between gap-2 py-1.5 text-[11px]"
                  >
                    <span className="min-w-0 truncate text-zinc-300">
                      {topic.workspaceName}
                    </span>
                    <span className="shrink-0 tabular-nums text-zinc-500">
                      {number.format(topic.answers)} ·{' '}
                      {number.format(topic.totalTokens)} tokens
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-[11px] text-zinc-600">
              {t('settings.usage.empty')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
