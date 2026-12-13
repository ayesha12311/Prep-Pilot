import { useCallback, useEffect, useRef, useState } from 'react';

export const DEFAULT_SPEECH_LANG = import.meta.env?.VITE_SPEECH_LANG || 'en-IN';

const SILENCE_HINT_MS = 8000;
const MAX_NETWORK_FAILURES = 3;
const MAX_INSTANT_ENDS = 5;

// One audio engine for the page: opening and closing one for every answer is slow and can crash it.
let sharedAudio = null;
function audioEngine() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  if (!sharedAudio || sharedAudio.state === 'closed') sharedAudio = new Context();
  return sharedAudio;
}

const getRecognition = () =>
  typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null;

// Errors from getUserMedia: the clearest signal for what is wrong with the microphone.
function microphoneError(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return { kind: 'denied', message: 'Microphone permission is blocked. Allow it from the address bar, then press Try again.' };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return { kind: 'missing', message: 'No microphone was found. Connect one, then press Try again.' };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return { kind: 'busy', message: 'The microphone is being used by another app. Close it, then press Try again.' };
  }
  return { kind: 'error', message: 'The microphone could not be started. Press Try again or type your answer.' };
}

const FATAL_RECOGNITION_ERRORS = {
  'not-allowed': { kind: 'denied', message: 'Speech recognition is not allowed. Allow the microphone for this site, then press Try again.' },
  'service-not-allowed': { kind: 'service', message: 'This browser does not allow speech recognition here. Use Record answer or type instead.' },
  'audio-capture': { kind: 'missing', message: 'No sound can be captured from the microphone. Check your input device, then press Try again.' },
  'language-not-supported': { kind: 'language', message: 'This language is not supported for speech recognition. Choose another one.' }
};
const NETWORK_ERROR = {
  kind: 'network',
  message: 'The speech service cannot be reached. Check your internet connection, or use Record answer or type instead.'
};

/**
 * Listens for as long as `enabled` is true, restarting recognition whenever the browser ends it.
 * Finished phrases go to `onPhrase(sessionKey, text)`. Words still unfinished when listening
 * stops are delivered too, unless the caller claimed them first with `takeInterim()`.
 */
export function useLiveSpeech({ enabled, lang, sessionKey, onPhrase }) {
  const isSupported = Boolean(getRecognition());
  const [status, setStatus] = useState('off'); // off | starting | listening | error
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);    // { kind, message } | null
  const [soundHeard, setSoundHeard] = useState(false);
  const [silent, setSilent] = useState(false);
  const [recognizedAt, setRecognizedAt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const levelRef = useRef(null);
  const interimRef = useRef('');
  const phraseRef = useRef(onPhrase);
  phraseRef.current = onPhrase;

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const takeInterim = useCallback(() => {
    const words = interimRef.current.trim();
    interimRef.current = '';
    setInterim('');
    return words;
  }, []);

  useEffect(() => {
    setError(null);
    if (!enabled || !isSupported) {
      setStatus('off');
      return undefined;
    }

    let stopped = false;   // this effect run is over
    let gaveUp = false;    // a fatal error: do not restart
    let recognition = null;
    let restartTimer = null;
    let silenceTimer = null;
    let stream = null;
    let audioNode = null;
    let frame = null;
    let networkFailures = 0;
    let instantEnds = 0;

    const flush = () => {
      const words = takeInterim();
      if (words) phraseRef.current(sessionKey, words);
    };
    const fail = (problem) => {
      gaveUp = true;
      clearTimeout(restartTimer);
      clearTimeout(silenceTimer);
      setError(problem);
      setStatus('error');
    };
    const armSilenceHint = () => {
      clearTimeout(silenceTimer);
      setSilent(false);
      silenceTimer = setTimeout(() => setSilent(true), SILENCE_HINT_MS);
    };

    const begin = () => {
      if (stopped || gaveUp) return;
      const startedAt = Date.now();
      const current = new (getRecognition())();
      recognition = current;
      current.lang = lang;
      current.continuous = true;
      current.interimResults = true;
      current.onstart = () => setStatus('listening');
      current.onresult = (event) => {
        let pending = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const text = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            if (text.trim()) {
              phraseRef.current(sessionKey, text.trim());
              setRecognizedAt(Date.now());
            }
          } else pending += text;
        }
        interimRef.current = pending;
        setInterim(pending);
        networkFailures = 0;
        instantEnds = 0;
        setError(null);
        armSilenceHint();
      };
      current.onerror = (event) => {
        if (FATAL_RECOGNITION_ERRORS[event.error]) fail(FATAL_RECOGNITION_ERRORS[event.error]);
        else if (event.error === 'network') {
          networkFailures += 1;
          if (networkFailures >= MAX_NETWORK_FAILURES) fail(NETWORK_ERROR);
          else setError({ kind: 'network', message: 'Network interrupted. Reconnecting to the speech service…' });
        }
        // 'no-speech' and 'aborted' are followed by onend, which restarts.
      };
      current.onend = () => {
        if (stopped || gaveUp) return;
        flush();
        instantEnds = Date.now() - startedAt < 1000 ? instantEnds + 1 : 0;
        if (instantEnds >= MAX_INSTANT_ENDS) {
          fail({ kind: 'error', message: 'Speech recognition keeps stopping. Press Try again, or use Record answer or type instead.' });
          return;
        }
        setStatus('starting');
        restartTimer = setTimeout(begin, 250 + instantEnds * 500 + networkFailures * 1000);
      };
      try {
        current.start();
      } catch {
        current.onend();
      }
    };

    // Shows how loud the input is, without re-rendering on every frame.
    const meter = () => {
      const engine = audioEngine();
      if (!engine) return;
      engine.resume?.();
      const analyser = engine.createAnalyser();
      analyser.fftSize = 512;
      audioNode = engine.createMediaStreamSource(stream);
      audioNode.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      let loud = false;
      let quietFrames = 0;
      const draw = () => {
        analyser.getByteTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / samples.length);
        if (levelRef.current) levelRef.current.style.width = `${Math.min(100, Math.round(rms * 500))}%`;
        quietFrames = rms > 0.04 ? 0 : quietFrames + 1;
        const next = quietFrames === 0 || (loud && quietFrames < 30);
        if (next !== loud) {
          loud = next;
          setSoundHeard(next);
        }
        frame = requestAnimationFrame(draw);
      };
      draw();
    };

    const open = async () => {
      setStatus('starting');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (problem) {
        if (!stopped) fail(microphoneError(problem));
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      // Android gives the microphone to one consumer at a time, so release it for recognition.
      if (/Android/i.test(navigator.userAgent || '')) stream.getTracks().forEach((track) => track.stop());
      else {
        try {
          meter();
        } catch {
          // No level meter; recognition still works.
        }
      }
      armSilenceHint();
      begin();
    };

    const offline = () => {
      try {
        recognition?.abort();
      } catch {
        // Already stopped.
      }
      fail(NETWORK_ERROR);
    };
    const online = () => retry();
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    open();

    return () => {
      stopped = true;
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
      clearTimeout(restartTimer);
      clearTimeout(silenceTimer);
      if (frame !== null) cancelAnimationFrame(frame);
      audioNode?.disconnect();
      stream?.getTracks().forEach((track) => track.stop());
      if (recognition) {
        recognition.onstart = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          // Already stopped.
        }
      }
      flush();
      setSoundHeard(false);
      setSilent(false);
      setStatus('off');
    };
  }, [enabled, isSupported, lang, sessionKey, attempt, retry, takeInterim]);

  return { isSupported, status, interim, error, soundHeard, silent, recognizedAt, levelRef, retry, takeInterim };
}
