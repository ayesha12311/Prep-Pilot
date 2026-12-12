import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSpeech } from '../useSpeech';

describe('useSpeech', () => {
  let originalSpeechSynthesis;
  let originalUtterance;
  let spokenUtterances;

  beforeEach(() => {
    originalSpeechSynthesis = window.speechSynthesis;
    originalUtterance = window.SpeechSynthesisUtterance;
    spokenUtterances = [];

    window.speechSynthesis = {
      speak: vi.fn((utterance) => {
        spokenUtterances.push(utterance);
        utterance.onstart?.();
      }),
      cancel: vi.fn(),
    };

    window.SpeechSynthesisUtterance = class MockUtterance {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.onstart = null;
        this.onend = null;
        this.onerror = null;
      }
    };
  });

  afterEach(() => {
    window.speechSynthesis = originalSpeechSynthesis;
    window.SpeechSynthesisUtterance = originalUtterance;
  });

  it('speaks, replays, stops, and handles mute cleanly', () => {
    const { result } = renderHook(() => useSpeech());
    expect(result.current.isSupported).toBe(true);
    expect(result.current.isMuted).toBe(false);

    act(() => {
      expect(result.current.speak('Tell me about yourself')).toBe(true);
    });
    expect(spokenUtterances).toHaveLength(1);
    expect(spokenUtterances[0].text).toBe('Tell me about yourself');
    expect(result.current.isSpeaking).toBe(true);

    act(() => {
      spokenUtterances[0].onend?.();
    });
    expect(result.current.isSpeaking).toBe(false);

    act(() => {
      expect(result.current.replay()).toBe(true);
    });
    expect(spokenUtterances).toHaveLength(2);

    act(() => {
      expect(result.current.toggleMute()).toBe(true);
    });
    expect(result.current.isMuted).toBe(true);
    expect(result.current.isSpeaking).toBe(false);
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();

    act(() => {
      expect(result.current.speak('Should be muted')).toBe(false);
    });
    expect(spokenUtterances).toHaveLength(2);
  });
});
