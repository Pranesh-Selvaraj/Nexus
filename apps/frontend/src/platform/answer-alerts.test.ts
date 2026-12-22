import { afterEach, describe, expect, it } from 'vitest';

import {
  answerAlertPrefs,
  notifyAnswerReady,
  playAnswerChime,
  setAnswerAlert,
} from './answer-alerts';

afterEach(() => {
  setAnswerAlert('browser', false);
  setAnswerAlert('sound', false);
});

describe('answer alerts', () => {
  it('is off by default and remembers a switched-on choice', () => {
    setAnswerAlert('browser', false);
    setAnswerAlert('sound', false);
    expect(answerAlertPrefs()).toEqual({ browser: false, sound: false });
    setAnswerAlert('sound', true);
    expect(answerAlertPrefs().sound).toBe(true);
    setAnswerAlert('browser', true);
    expect(answerAlertPrefs().browser).toBe(true);
  });

  it('does not notify when the preference is off', () => {
    expect(notifyAnswerReady({ title: 'Done', body: 'Answer' })).toBe(false);
  });

  it('does not play a chime when sound is off, and fails softly without audio', () => {
    expect(playAnswerChime()).toBe(false);
    setAnswerAlert('sound', true);
    // jsdom has no AudioContext: the helper reports failure instead of throwing.
    expect(() => playAnswerChime()).not.toThrow();
  });
});
