import { useCallback, useEffect, useRef, useState } from 'react';

export function useSpeech() {
  const [isSupported] = useState(
    () =>
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      'SpeechSynthesisUtterance' in window
  );
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState(null);
  const [lastText, setLastText] = useState('');

  const isMutedRef = useRef(false);

  const stop = useCallback(() => {
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [isSupported]);

  const speak = useCallback(
    (text, { onStart, onFinish } = {}) => {
      if (!isSupported) {
        setError('Speech output is not supported in this browser.');
        return false;
      }

      const message = String(text || '').trim();
      if (!message) {
        setError('There is no question to speak.');
        return false;
      }

      // Save last spoken text even if muted so replay/unmute can still access it.
      setLastText(message);

      if (isMutedRef.current) return false;

      window.speechSynthesis.cancel();
      setError(null);

      const utterance = new SpeechSynthesisUtterance(message);
      utterance.lang = 'en-US';
      utterance.rate = 1;
      utterance.pitch = 1;

      utterance.onstart = () => {
        setIsSpeaking(true);
        onStart?.();
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        onFinish?.(true);
      };
      utterance.onerror = (event) => {
        setIsSpeaking(false);
        onFinish?.(false);
        if (event?.error !== 'canceled' && event?.error !== 'interrupted') {
          setError('Unable to play the spoken question.');
        }
      };

      window.speechSynthesis.speak(utterance);
      return true;
    },
    [isSupported]
  );

  const replay = useCallback(() => {
    if (!lastText || isMutedRef.current) return false;
    return speak(lastText);
  }, [lastText, speak]);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (nextMuted && isSupported) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    return nextMuted;
  }, [isSupported]);

  useEffect(() => {
    return () => {
      if (isSupported) window.speechSynthesis.cancel();
    };
  }, [isSupported]);

  return {
    speak,
    replay,
    stop,
    isSupported,
    isMuted,
    isSpeaking,
    lastText,
    error,
    toggleMute,
  };
}

export default useSpeech;
