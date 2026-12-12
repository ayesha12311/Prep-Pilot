import { useCallback, useRef } from 'react';
import { useAudioRecorder as useRecorder } from '../useAudioRecorder';

export function useAudioRecorder() {
  const completed = useRef(null);
  const recorder = useRecorder({
    maxDurationMs: 120000,
    onRecordingComplete: ({ blob }) => { completed.current = blob; },
  });
  const { startRecording, stopRecording, resetRecording } = recorder;

  const start = useCallback(async () => {
    if (!await startRecording()) throw new Error('Could not start the microphone. Check permission and try again.');
    completed.current = null;
  }, [startRecording]);

  const stop = useCallback(async () => {
    // The two-minute timer may have already stopped the underlying recorder.
    const blob = completed.current ?? await stopRecording();
    if (!blob?.size) throw new Error('No audio was captured. Please record again.');
    return blob;
  }, [stopRecording]);

  const discard = useCallback(() => {
    completed.current = null;
    resetRecording();
  }, [resetRecording]);

  return {
    start, stop, discard,
    isRecording: recorder.isRecording,
    hasRecording: recorder.status === 'stopping' || Boolean(recorder.audioBlob?.size),
    error: recorder.error?.message || null,
  };
}
