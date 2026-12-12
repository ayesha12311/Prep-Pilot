import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Preferred MIME types compatible with the Prep-Pilot backend upload format (webm).
 * OGG and MP4 are intentionally excluded until backend format support is confirmed.
 */
export const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
];

/**
 * Safely checks whether browser microphone capture and MediaRecorder are available.
 */
export function isAudioRecordingSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') &&
    typeof window.MediaRecorder !== 'undefined'
  );
}

/**
 * Selects the highest-priority supported audio/webm MIME type.
 * Returns '' if MediaRecorder.isTypeSupported is unavailable or matches none.
 */
export function selectSupportedMimeType() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }

  const Recorder = window.MediaRecorder;
  if (typeof Recorder.isTypeSupported !== 'function') {
    return '';
  }

  for (const mime of PREFERRED_AUDIO_MIME_TYPES) {
    if (Recorder.isTypeSupported(mime)) {
      return mime;
    }
  }

  return '';
}

function stopStreamTracks(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks during cleanup
    }
  }
}

function mapMediaError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'MIC_PERMISSION_DENIED',
      message: 'Microphone permission was denied. Please allow microphone access and try again.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'MIC_NOT_FOUND',
      message: 'No microphone was found on this device.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'MIC_IN_USE',
      message: 'Microphone is currently unavailable or in use by another application.',
    };
  }
  return {
    code: 'RECORDER_ERROR',
    message: err?.message || 'Failed to record audio from microphone.',
  };
}

/**
 * useAudioRecorder â€” Person 3 (Task 1)
 *
 * Captures microphone audio via MediaRecorder and returns an audio Blob (webm).
 * Releases microphone tracks, timers, and object URLs on stop, error, reset, and unmount.
 */
export function useAudioRecorder({
  maxDurationMs = 120000,
  timesliceMs = 250,
  onRecordingComplete,
} = {}) {
  const isSupported = isAudioRecordingSupported();

  const [status, setStatus] = useState('idle');
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [mimeType, setMimeType] = useState('');
  const [durationMs, setDurationMs] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [peakLevel, setPeakLevel] = useState(0);
  const [error, setError] = useState(null);

  const isMountedRef = useRef(true);
  const requestEpochRef = useRef(0);
  const activePhaseRef = useRef('idle');
  const mediaStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const selectedMimeRef = useRef('');
  const startTimeRef = useRef(0);
  const durationIntervalRef = useRef(null);
  const levelIntervalRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const peakLevelRef = useRef(0);
  const maxDurationTimeoutRef = useRef(null);
  const objectUrlRef = useRef(null);
  const stopPromiseRef = useRef(null);
  const stopResolverRef = useRef(null);
  const discardOnStopRef = useRef(false);
  const onRecordingCompleteRef = useRef(onRecordingComplete);
  const stopRecordingRef = useRef(null);

  useEffect(() => {
    onRecordingCompleteRef.current = onRecordingComplete;
  }, [onRecordingComplete]);

  const stopLevelMonitor = useCallback(() => {
    if (levelIntervalRef.current !== null) {
      clearInterval(levelIntervalRef.current);
      levelIntervalRef.current = null;
    }
    analyserRef.current = null;
    const ctx = audioContextRef.current;
    audioContextRef.current = null;
    if (ctx && typeof ctx.close === 'function') {
      try {
        ctx.close();
      } catch {
        // Ignore AudioContext close errors
      }
    }
    if (isMountedRef.current) {
      setAudioLevel(0);
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (durationIntervalRef.current !== null) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    if (maxDurationTimeoutRef.current !== null) {
      clearTimeout(maxDurationTimeoutRef.current);
      maxDurationTimeoutRef.current = null;
    }
    stopLevelMonitor();
  }, [stopLevelMonitor]);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    if (mediaStreamRef.current) {
      stopStreamTracks(mediaStreamRef.current);
      mediaStreamRef.current = null;
    }
  }, []);

  const settleStopPromise = useCallback((result) => {
    const resolver = stopResolverRef.current;
    stopResolverRef.current = null;
    stopPromiseRef.current = null;
    if (resolver) {
      resolver(result);
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (activePhaseRef.current === 'requesting') {
      return Promise.resolve(null);
    }

    if (activePhaseRef.current === 'stopping' && stopPromiseRef.current) {
      return stopPromiseRef.current;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      clearTimers();
      releaseStream();
      mediaRecorderRef.current = null;
      activePhaseRef.current = 'idle';
      return Promise.resolve(null);
    }

    activePhaseRef.current = 'stopping';
    if (isMountedRef.current) {
      setStatus('stopping');
    }

    const promise = new Promise((resolve) => {
      stopResolverRef.current = resolve;
    });
    stopPromiseRef.current = promise;

    try {
      recorder.stop();
    } catch (err) {
      clearTimers();
      releaseStream();
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      activePhaseRef.current = 'error';
      if (isMountedRef.current) {
        setError(mapMediaError(err));
        setStatus('error');
      }
      settleStopPromise(null);
    }

    return promise;
  }, [clearTimers, releaseStream, settleStopPromise]);

  useEffect(() => {
    stopRecordingRef.current = stopRecording;
  }, [stopRecording]);

  const startRecording = useCallback(async () => {
    if (
      activePhaseRef.current === 'requesting' ||
      activePhaseRef.current === 'recording' ||
      activePhaseRef.current === 'stopping' ||
      stopPromiseRef.current
    ) {
      return false;
    }

    if (!isAudioRecordingSupported()) {
      activePhaseRef.current = 'error';
      if (isMountedRef.current) {
        setError({
          code: 'UNSUPPORTED_BROWSER',
          message: 'Audio recording is not supported in this browser.',
        });
        setStatus('error');
      }
      return false;
    }

    const myEpoch = ++requestEpochRef.current;
    activePhaseRef.current = 'requesting';
    discardOnStopRef.current = false;
    clearTimers();
    releaseStream();
    revokeObjectUrl();
    chunksRef.current = [];

    if (isMountedRef.current) {
      setError(null);
      setAudioBlob(null);
      setAudioUrl(null);
      setDurationMs(0);
      setAudioLevel(0);
      setPeakLevel(0);
      setStatus('requesting');
    }
    peakLevelRef.current = 0;

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (!isMountedRef.current || requestEpochRef.current !== myEpoch) {
        return false;
      }
      activePhaseRef.current = 'error';
      setError(mapMediaError(err));
      setStatus('error');
      return false;
    }

    // If unmount or reset occurred while getUserMedia was pending, release tracks immediately.
    if (!isMountedRef.current || requestEpochRef.current !== myEpoch) {
      stopStreamTracks(stream);
      return false;
    }

    try {
      const preferredMime = selectSupportedMimeType();
      selectedMimeRef.current = preferredMime;
      const Recorder = window.MediaRecorder;
      const recorder = preferredMime
        ? new Recorder(stream, { mimeType: preferredMime })
        : new Recorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (requestEpochRef.current !== myEpoch) return;
        if (event?.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = (event) => {
        if (requestEpochRef.current !== myEpoch) {
          stopStreamTracks(stream);
          return;
        }
        const recorderErr = event?.error || new Error('MediaRecorder encountered an error.');
        clearTimers();
        releaseStream();
        mediaRecorderRef.current = null;
        chunksRef.current = [];
        activePhaseRef.current = 'error';

        if (isMountedRef.current && !discardOnStopRef.current) {
          setError(mapMediaError(recorderErr));
          setStatus('error');
        }
        settleStopPromise(null);
      };

      recorder.onstop = () => {
        if (requestEpochRef.current !== myEpoch) {
          stopStreamTracks(stream);
          return;
        }

        clearTimers();
        releaseStream();
        mediaRecorderRef.current = null;

        const shouldDiscard = discardOnStopRef.current || !isMountedRef.current;

        if (shouldDiscard) {
          chunksRef.current = [];
          activePhaseRef.current = 'idle';
          settleStopPromise(null);
          return;
        }

        const resolvedMime =
          recorder.mimeType ||
          selectedMimeRef.current ||
          chunksRef.current[0]?.type ||
          'audio/webm';
        const finalBlob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];

        const finalDurationMs = startTimeRef.current
          ? Math.max(0, Date.now() - startTimeRef.current)
          : 0;

        let nextUrl = null;
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          nextUrl = URL.createObjectURL(finalBlob);
          objectUrlRef.current = nextUrl;
        }

        activePhaseRef.current = 'stopped';
        setAudioBlob(finalBlob);
        setAudioUrl(nextUrl);
        setMimeType(finalBlob.type || resolvedMime);
        setDurationMs(finalDurationMs);
        setPeakLevel(peakLevelRef.current);
        setStatus('stopped');

        if (typeof onRecordingCompleteRef.current === 'function') {
          onRecordingCompleteRef.current({
            blob: finalBlob,
            mimeType: finalBlob.type || resolvedMime,
            durationMs: finalDurationMs,
            peakLevel: peakLevelRef.current,
          });
        }

        settleStopPromise(finalBlob);
      };

      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            ctx.resume().catch(() => {});
          }
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          audioContextRef.current = ctx;
          analyserRef.current = analyser;
          const samples = new Float32Array(analyser.fftSize);
          levelIntervalRef.current = setInterval(() => {
            if (!isMountedRef.current || requestEpochRef.current !== myEpoch || !analyserRef.current) {
              return;
            }
            if (typeof analyserRef.current.getFloatTimeDomainData === 'function') {
              analyserRef.current.getFloatTimeDomainData(samples);
              let sumSq = 0;
              for (let i = 0; i < samples.length; i += 1) {
                sumSq += samples[i] * samples[i];
              }
              const rms = Math.min(1, Math.sqrt(sumSq / samples.length));
              if (rms > peakLevelRef.current) {
                peakLevelRef.current = rms;
                setPeakLevel(rms);
              }
              setAudioLevel(rms);
            }
          }, 100);
        }
      } catch {
        // Optional live meter cleanly skipped if AudioContext is unavailable
      }

      startTimeRef.current = Date.now();
      if (timesliceMs > 0) {
        recorder.start(timesliceMs);
      } else {
        recorder.start();
      }

      durationIntervalRef.current = setInterval(() => {
        if (isMountedRef.current && startTimeRef.current && requestEpochRef.current === myEpoch) {
          setDurationMs(Date.now() - startTimeRef.current);
        }
      }, 100);

      if (maxDurationMs > 0) {
        maxDurationTimeoutRef.current = setTimeout(() => {
          if (requestEpochRef.current === myEpoch) {
            stopRecordingRef.current?.();
          }
        }, maxDurationMs);
      }

      activePhaseRef.current = 'recording';
      setMimeType(recorder.mimeType || preferredMime || 'audio/webm');
      setStatus('recording');
      return true;
    } catch (err) {
      clearTimers();
      stopStreamTracks(stream);
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      activePhaseRef.current = 'error';

      if (isMountedRef.current && requestEpochRef.current === myEpoch) {
        setError(mapMediaError(err));
        setStatus('error');
      }
      return false;
    }
  }, [clearTimers, maxDurationMs, releaseStream, revokeObjectUrl, settleStopPromise, timesliceMs]);

  const resetRecording = useCallback(() => {
    requestEpochRef.current += 1;
    activePhaseRef.current = 'idle';
    discardOnStopRef.current = true;
    clearTimers();

    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onerror = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore stop errors during reset
        }
      }
    }

    releaseStream();
    revokeObjectUrl();
    chunksRef.current = [];
    startTimeRef.current = 0;
    peakLevelRef.current = 0;
    settleStopPromise(null);

    if (isMountedRef.current) {
      setAudioBlob(null);
      setAudioUrl(null);
      setMimeType('');
      setDurationMs(0);
      setAudioLevel(0);
      setPeakLevel(0);
      setError(null);
      setStatus('idle');
    }
  }, [clearTimers, releaseStream, revokeObjectUrl, settleStopPromise]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      requestEpochRef.current += 1;
      activePhaseRef.current = 'idle';
      discardOnStopRef.current = true;
      clearTimers();

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onerror = null;
        recorder.onstop = null;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // Ignore stop errors during unmount
          }
        }
      }

      releaseStream();
      revokeObjectUrl();
      chunksRef.current = [];
      settleStopPromise(null);
    };
  }, [clearTimers, releaseStream, revokeObjectUrl, settleStopPromise]);

  return {
    status,
    isRecording: status === 'recording',
    isSupported,
    audioBlob,
    audioUrl,
    mimeType,
    durationMs,
    audioLevel,
    peakLevel,
    error,
    startRecording,
    stopRecording,
    resetRecording,
  };
}

export default useAudioRecorder;
