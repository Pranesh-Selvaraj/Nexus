import { deviceLabel } from '@nexus/contracts';

import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

function when(iso: string | null): string {
  if (!iso) return 'never';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/**
 * Your sessions.
 *
 * A session list is only useful if you can recognise a row, so each one carries
 * the browser it was created from, when it was last used and whether it is this
 * browser. Ending the current session signs this browser out on the next request;
 * "sign out other sessions" is the move after "I left it signed in somewhere".
 */
export function SessionsCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const sessions = trpc.account.sessions.useQuery(undefined);
  const revoke = trpc.account.revokeSession.useMutation({
    onSuccess: () => {
      void utils.account.sessions.invalidate();
      toast.push({ kind: 'success', message: 'Session ended' });
    },
  });
  const revokeOthers = trpc.account.revokeOtherSessions.useMutation({
    onSuccess: (result) => {
      void utils.account.sessions.invalidate();
      toast.push({
        kind: 'success',
        message:
          result.revoked === 0
            ? 'No other sessions were signed in'
            : `Signed out ${result.revoked} other session${result.revoked === 1 ? '' : 's'}`,
      });
    },
  });

  const rows = sessions.data ?? [];
  const others = rows.filter((row) => !row.current).length;

  return (
    <div>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li key={row.id} className="flex items-start gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-zinc-200">
                {deviceLabel(row.userAgent)}
                {row.current && (
                  <span className="rounded border border-emerald-800/60 bg-emerald-950/30 px-1 text-[10px] text-emerald-300">
                    this device
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Signed in {when(row.createdAt)} · last used{' '}
                {when(row.lastSeenAt)}
                {row.ip ? ` · ${row.ip}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => revoke.mutate({ sessionId: row.id })}
              disabled={revoke.isPending}
              aria-label={`End session: ${deviceLabel(row.userAgent)}`}
              className="shrink-0 rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-red-300 disabled:opacity-40"
            >
              {row.current ? 'Sign out' : 'End'}
            </button>
          </li>
        ))}
        {sessions.isSuccess && rows.length === 0 && (
          <li className="px-5 py-4 text-[11px] leading-relaxed text-zinc-500">
            No active sessions. This instance does not use sign-in, or this
            browser is not signed in.
          </li>
        )}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
        <p className="text-[11px] text-zinc-500">
          {others === 0
            ? 'Only this browser is signed in.'
            : `${others} other session${others === 1 ? '' : 's'} signed in.`}
        </p>
        <button
          type="button"
          onClick={() => revokeOthers.mutate()}
          disabled={revokeOthers.isPending || others === 0}
          className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover disabled:opacity-40"
        >
          {revokeOthers.isPending ? 'Signing out…' : 'Sign out other sessions'}
        </button>
      </div>
    </div>
  );
}

/**
 * Accounts on this instance (owner only).
 *
 * Deliberately narrow: see who has an account, how many sessions each has, and
 * sign one out everywhere. Disabling or deleting an account is a different
 * decision and is not smuggled into a list.
 */
export function AccountsCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const users = trpc.account.users.useQuery(undefined);
  const setDisabled = trpc.account.setUserDisabled.useMutation({
    onSuccess: () => void utils.account.users.invalidate(),
  });
  const deleteUser = trpc.account.deleteUser.useMutation({
    onSuccess: () => void utils.account.users.invalidate(),
  });
  const revokeAll = trpc.account.revokeUserSessions.useMutation({
    onSuccess: (result) => {
      void utils.account.users.invalidate();
      void utils.account.sessions.invalidate();
      toast.push({
        kind: 'success',
        message: `Signed out ${result.revoked} session${result.revoked === 1 ? '' : 's'}`,
      });
    },
  });

  return (
    <ul className="divide-y divide-line">
      {(users.data ?? []).map((user) => (
        <li key={user.id} className="flex items-start gap-3 px-5 py-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-zinc-200">
              {user.name ?? user.email}
              {user.isSelf && (
                <span className="rounded border border-line px-1 text-[10px] text-zinc-500">
                  you
                </span>
              )}
              {user.disabled && (
                <span className="rounded border border-amber-800/60 bg-amber-950/30 px-1 text-[10px] text-amber-300">
                  disabled
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {user.email} · joined{' '}
              {new Date(user.createdAt).toLocaleDateString()} ·{' '}
              {user.sessionCount} active session
              {user.sessionCount === 1 ? '' : 's'}
            </p>
          </div>
          <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => revokeAll.mutate({ userId: user.id })}
              disabled={revokeAll.isPending || user.sessionCount === 0}
              aria-label={`Sign out ${user.email} everywhere`}
              className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover disabled:opacity-40"
            >
              Sign out
            </button>
            {!user.isSelf && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setDisabled.mutate({
                      userId: user.id,
                      disabled: !user.disabled,
                    })
                  }
                  disabled={setDisabled.isPending}
                  aria-label={`${user.disabled ? 'Enable' : 'Disable'} ${user.email}`}
                  className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-amber-300 disabled:opacity-40"
                >
                  {user.disabled ? 'Enable' : 'Disable'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteUser.mutate({ userId: user.id })}
                  disabled={deleteUser.isPending}
                  aria-label={`Delete ${user.email}`}
                  className="rounded-lg border border-line px-2 py-1 text-[11px] text-zinc-400 transition-colors hover:bg-surface-hover hover:text-red-300 disabled:opacity-40"
                >
                  Delete
                </button>
              </>
            )}
          </span>
        </li>
      ))}
      {users.isSuccess && (users.data ?? []).length === 0 && (
        <li className="px-5 py-4 text-[11px] text-zinc-500">
          No accounts on this instance.
        </li>
      )}
    </ul>
  );
}
