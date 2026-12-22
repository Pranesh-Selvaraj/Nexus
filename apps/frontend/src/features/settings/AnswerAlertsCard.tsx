import { useEffect, useState } from 'react';

import { useToast } from '../../components/Toast';
import { playAnswerChime, useAnswerAlerts } from '../../platform/answer-alerts';
import { SettingsCard } from './SettingsSection';

type PermissionState = NotificationPermission | 'unsupported';

function permissionState(): PermissionState {
  return typeof Notification === 'undefined'
    ? 'unsupported'
    : Notification.permission;
}

/**
 * Answer alerts (per device, off by default): a browser notification when an
 * answer finishes in a background tab, and a short chime when any answer
 * finishes. Permission is requested only when the switch is turned on.
 */
export function AnswerAlertsCard() {
  const toast = useToast();
  const { prefs, setBrowser, setSound } = useAnswerAlerts();
  const [permission, setPermission] =
    useState<PermissionState>(permissionState);

  // The permission can change in browser site settings while this page stays
  // open; re-read it when the window regains focus so the switch is not stale.
  useEffect(() => {
    const refresh = () => setPermission(permissionState());
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  async function toggleBrowser() {
    if (prefs.browser) {
      setBrowser(false);
      return;
    }
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      return;
    }
    let result = Notification.permission;
    if (result === 'default') {
      result = await Notification.requestPermission();
    }
    setPermission(result);
    if (result === 'granted') {
      setBrowser(true);
      return;
    }
    toast.push({
      kind: 'info',
      message:
        result === 'denied'
          ? 'Notifications are blocked for this site in your browser settings.'
          : 'Notification permission was not granted.',
    });
  }

  const browserHint =
    permission === 'unsupported'
      ? 'This browser does not support notifications.'
      : permission === 'denied'
        ? 'Blocked by this browser for this site — allow notifications in site settings to use this.'
        : 'On — answers notify you when this tab is in the background.';

  return (
    <SettingsCard
      title="Answer alerts"
      description="For this device. Off by default; notifications only fire while this tab is in the background."
    >
      <div className="divide-y divide-line">
        <div className="flex items-start justify-between gap-4 px-5 py-3">
          <div className="min-w-0">
            <p className="text-[12px] text-zinc-200">
              Browser notification when an answer finishes
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">
              {prefs.browser
                ? browserHint
                : 'Turning this on asks your browser for permission.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.browser}
            aria-label="Browser notification when an answer finishes"
            disabled={permission === 'unsupported' || permission === 'denied'}
            onClick={() => void toggleBrowser()}
            className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors disabled:opacity-40 ${
              prefs.browser ? 'bg-nexus-600' : 'bg-line'
            }`}
          >
            <span
              className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${
                prefs.browser ? 'start-[19px]' : 'start-[3px]'
              }`}
            />
          </button>
        </div>
        <div className="flex items-start justify-between gap-4 px-5 py-3">
          <div className="min-w-0">
            <p className="text-[12px] text-zinc-200">
              Sound when an answer finishes
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">
              A short two-note chime, played in this browser.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => playAnswerChime(true)}
              className="rounded-lg border border-line px-2.5 py-1 text-[11px] text-zinc-300 transition-colors hover:bg-surface-hover"
            >
              Play preview
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.sound}
              aria-label="Sound when an answer finishes"
              onClick={() => setSound(!prefs.sound)}
              className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors ${
                prefs.sound ? 'bg-nexus-600' : 'bg-line'
              }`}
            >
              <span
                className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${
                  prefs.sound ? 'start-[19px]' : 'start-[3px]'
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </SettingsCard>
  );
}
