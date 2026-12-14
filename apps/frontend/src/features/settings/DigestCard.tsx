import { trpc } from '../../platform/trpc';
import { useToast } from '../../components/Toast';

/**
 * Email digests of unread notifications.
 *
 * Off by default and honest about why: without SMTP the choice is still shown,
 * but the card says mail cannot go out, so nobody waits for a digest that will
 * never arrive. "Send one now" is the only way to know a mail setup works.
 */
export function DigestCard() {
  const toast = useToast();
  const utils = trpc.useUtils();
  const settings = trpc.notifications.digest.useQuery(undefined);
  const setPreference = trpc.notifications.setDigest.useMutation({
    onSuccess: () => void utils.notifications.digest.invalidate(),
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });
  const sendNow = trpc.notifications.sendDigest.useMutation({
    onSuccess: (result) => {
      const message =
        result.reason === 'sent'
          ? `Digest sent with ${result.items} notification${result.items === 1 ? '' : 's'}.`
          : result.reason === 'mail_disabled'
            ? 'Mail is not configured on this instance, so nothing was sent.'
            : result.reason === 'nothing_unread'
              ? 'Nothing unread — there is nothing to send.'
              : 'The mail server rejected the digest. Check the SMTP settings.';
      toast.push({
        kind: result.reason === 'sent' ? 'success' : 'info',
        message,
      });
      void utils.notifications.digest.invalidate();
    },
    onError: (error) => toast.push({ kind: 'error', message: error.message }),
  });

  const value = settings.data?.preference ?? 'off';
  const mailEnabled = settings.data?.mailEnabled ?? false;

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-[12px] text-zinc-300">
        <span>Email me a digest of unread notifications</span>
        <select
          value={value}
          disabled={setPreference.isPending || settings.isLoading}
          onChange={(event) =>
            setPreference.mutate({
              preference: event.target.value as 'off' | 'daily' | 'weekly',
            })
          }
          aria-label="Digest frequency"
          className="rounded-lg border border-line bg-surface-hover px-2 py-1 text-[12px] text-zinc-200 outline-none focus:border-nexus-500 disabled:opacity-50"
        >
          <option value="off">Never</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
        </select>
      </label>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        A digest lists what is still unread and is only sent when there is
        something to say, at most once per interval. It never replaces the bell.
      </p>

      {!mailEnabled && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-300">
          This instance has no mail server configured (<code>SMTP_URL</code>),
          so digests cannot be delivered. The setting is kept for when mail is
          enabled.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => sendNow.mutate()}
          disabled={sendNow.isPending}
          className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover disabled:opacity-40"
        >
          {sendNow.isPending ? 'Sending…' : 'Send one now'}
        </button>
        {settings.data?.lastSentAt && (
          <span className="text-[11px] text-zinc-500">
            Last sent {new Date(settings.data.lastSentAt).toLocaleString()}
          </span>
        )}
      </div>
    </div>
  );
}
