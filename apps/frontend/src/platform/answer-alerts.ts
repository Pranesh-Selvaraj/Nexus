import { useSyncExternalStore } from 'react';

/**
 * Per-device answer alerts: a browser notification when an answer finishes
 * while the tab is in the background, and/or a short chime when any answer
 * finishes. Stored on this device only, off by default — a sound nobody asked
 * for is a surprise, and notifications need the browser's permission anyway.
 */
export interface AnswerAlertPrefs {
  browser: boolean;
  sound: boolean;
}

const STORAGE_KEY = 'nexus.answerAlerts';
const listeners = new Set<() => void>();
const DEFAULT_PREFS: AnswerAlertPrefs = { browser: false, sound: false };
const EMPTY_SNAPSHOT: AnswerAlertPrefs = { browser: false, sound: false };

function read(): AnswerAlertPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AnswerAlertPrefs>;
    return { browser: parsed.browser === true, sound: parsed.sound === true };
  } catch {
    return DEFAULT_PREFS;
  }
}

let prefs: AnswerAlertPrefs = read();

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Private mode: the choice applies for this session.
  }
  for (const listener of listeners) listener();
}

export function answerAlertPrefs(): AnswerAlertPrefs {
  return prefs;
}

export function setAnswerAlert<K extends keyof AnswerAlertPrefs>(
  key: K,
  value: AnswerAlertPrefs[K],
): void {
  prefs = { ...prefs, [key]: value };
  save();
}

export function useAnswerAlerts() {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => prefs,
    () => EMPTY_SNAPSHOT,
  );
  return {
    prefs: value,
    setBrowser: (on: boolean) => setAnswerAlert('browser', on),
    setSound: (on: boolean) => setAnswerAlert('sound', on),
  };
}

/**
 * Notify that an answer finished, only while the tab is in the background.
 * Failures are swallowed: an alert is a nicety and must never break a chat.
 */
export function notifyAnswerReady(input: {
  title: string;
  body: string;
}): boolean {
  if (!prefs.browser) return false;
  if (typeof Notification === 'undefined') return false;
  if (typeof document !== 'undefined' && !document.hidden) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const notification = new Notification(input.title, {
      body: input.body.slice(0, 140),
      tag: 'nexus-answer',
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

/** A short two-note chime, synthesised so there is no sound file to ship. */
export function playAnswerChime(force = false): boolean {
  if (!prefs.sound && !force) return false;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return false;
    const context = new Ctor();
    const start = context.currentTime;
    [880, 1174.66].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const at = start + index * 0.12;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(0.07, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.3);
    });
    window.setTimeout(() => void context.close().catch(() => undefined), 900);
    return true;
  } catch {
    return false;
  }
}
