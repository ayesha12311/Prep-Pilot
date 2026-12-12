import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * MOCK text-to-speech for the AI interview screens (Person 4).
 * Simulates speaking with a timer; it never touches window.speechSynthesis.
 * Person 3 will replace this with the real implementation behind the same interface.
 *
 *   const { speak, cancel, isSpeaking } = useSpeechSynthesis();
 *   const finished = await speak('Tell me about yourself.');
 *
 * speak(text) resolves to true when the "speech" finishes, or false when it was
 * cut short by cancel(), a newer speak() call, or the component unmounting.
 * It never rejects, so callers do not hang or need try/catch.
 *
 * Optional timing (ms): useSpeechSynthesis({ msPerChar, minMs, maxMs })
 */
const DEFAULT_MS_PER_CHAR = 15;
const DEFAULT_MIN_MS = 400;
const DEFAULT_MAX_MS = 4000;

export function useSpeechSynthesis({
  msPerChar = DEFAULT_MS_PER_CHAR,
  minMs = DEFAULT_MIN_MS,
  maxMs = DEFAULT_MAX_MS,
} = {}) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const timerRef = useRef(null);
  const resolveRef = useRef(null);
  const mountedRef = useRef(false);

  // Stop the current mock speech and settle its promise with `finished`.
  const settle = useCallback((finished) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const resolve = resolveRef.current;
    resolveRef.current = null;
    if (resolve) resolve(finished);
  }, []);

  const speak = useCallback(
    (text) => {
      settle(false); // a new utterance interrupts the previous one

      const length = String(text ?? '').trim().length;
      const duration = Math.min(maxMs, Math.max(minMs, length * msPerChar));

      if (mountedRef.current) setIsSpeaking(true);
      return new Promise((resolve) => {
        resolveRef.current = resolve;
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          if (mountedRef.current) setIsSpeaking(false);
          settle(true);
        }, duration);
      });
    },
    [settle, msPerChar, minMs, maxMs]
  );

  const cancel = useCallback(() => {
    settle(false);
    if (mountedRef.current) setIsSpeaking(false);
  }, [settle]);

  useEffect(() => {
    mountedRef.current = true; // set here (not at init) so StrictMode's remount works
    return () => {
      mountedRef.current = false;
      settle(false);
    };
  }, [settle]);

  return { speak, cancel, isSpeaking };
}
