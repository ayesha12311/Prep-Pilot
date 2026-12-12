import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * MOCK audio recorder for the AI interview screens (Person 4).
 * It does NOT request microphone permission, call getUserMedia, or record audio.
 * Person 3 will replace this with the real implementation behind the same interface.
 *
 *   const { start, stop, isRecording, error } = useAudioRecorder();
 *   await start();
 *   const blob = await stop();   // Blob('mock-audio', 'audio/webm')
 *
 * start() resolves once "recording" has begun (async, like a real permission prompt).
 * stop() resolves to the placeholder Blob. If nothing is recording it rejects with an
 * Error whose code is 'NOT_RECORDING' and also sets `error` to its message.
 * `error` is a string or null; start() clears it.
 */
export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState(null);
  const recordingRef = useRef(false); // source of truth, so stop() right after start() works
  const mountedRef = useRef(false);

  const start = useCallback(async () => {
    recordingRef.current = true;
    if (mountedRef.current) {
      setError(null);
      setIsRecording(true);
    }
  }, []);

  const stop = useCallback(async () => {
    if (!recordingRef.current) {
      const err = new Error('Recording has not started. Start recording before stopping it.');
      err.code = 'NOT_RECORDING';
      if (mountedRef.current) setError(err.message);
      throw err;
    }
    recordingRef.current = false;
    if (mountedRef.current) setIsRecording(false);
    return new Blob(['mock-audio'], { type: 'audio/webm' });
  }, []);

  useEffect(() => {
    mountedRef.current = true; // set here (not at init) so StrictMode's remount works
    return () => {
      mountedRef.current = false;
      recordingRef.current = false; // nothing real to release in the mock
    };
  }, []);

  return { start, stop, isRecording, error };
}
