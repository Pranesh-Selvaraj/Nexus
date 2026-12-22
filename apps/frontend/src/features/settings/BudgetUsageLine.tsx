import { trpc } from '../../platform/trpc';

/** Today's per-account action budget counters, shown under the limit rows. */
export function BudgetUsageLine() {
  const budgets = trpc.usage.budgets.useQuery(undefined);
  if (!budgets.data) return null;
  const { day, modelCalls, researchProposals } = budgets.data;
  const limitLabel = (limit: number) =>
    limit > 0 ? `of ${limit}` : '(no limit set)';
  return (
    <p className="border-t border-line px-5 py-3 text-[11px] leading-relaxed text-zinc-500">
      Today ({day} UTC): {modelCalls.used} model call
      {modelCalls.used === 1 ? '' : 's'} {limitLabel(modelCalls.limit)} ·{' '}
      {researchProposals.used} research proposal
      {researchProposals.used === 1 ? '' : 's'}{' '}
      {limitLabel(researchProposals.limit)}. Counts reset at 00:00 UTC; a limit
      of 0 turns the cap off while usage stays visible.
    </p>
  );
}
