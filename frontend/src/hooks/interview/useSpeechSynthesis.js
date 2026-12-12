import { useCallback, useEffect, useRef } from 'react';
import { useSpeech } from '../useSpeech';

export function useSpeechSynthesis() {
  const { speak: play, stop, isSpeaking, isSupported } = useSpeech();
  const pending = useRef(null);

  const cancel = useCallback(() => {
    pending.current?.(false);
    stop();
  }, [stop]);

  const speak = useCallback((text) => {
    pending.current?.(false);
    return new Promise(resolve => {
      // Some browsers silently ignore autoplay. Only time out waiting for start.
      const timer = setTimeout(cancel, 4000);
      const finish = success => {
        if (pending.current !== finish) return;
        clearTimeout(timer);
        pending.current = null;
        resolve(success);
      };
      pending.current = finish;
      try {
        if (!play(text, { onStart: () => clearTimeout(timer), onFinish: finish })) finish(false);
      } catch {
        finish(false);
      }
    });
  }, [play, cancel]);

  useEffect(() => () => pending.current?.(false), []);
  return { speak, cancel, isSpeaking, isSupported };
}
