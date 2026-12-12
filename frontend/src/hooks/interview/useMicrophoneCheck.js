import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Microphone permission check for the AI interview setup screen (Person 4).
 *
 *   const { status, error, checkMicrophone, reset } = useMicrophoneCheck();
 *
 * status: 'idle' | 'checking' | 'granted' | 'denied' | 'unsupported' | 'error'
 * error:  a message to show the user, or null
 *
 * checkMicrophone() asks for AUDIO ONLY, then immediately stops every track it got.
 * Nothing is recorded, stored or uploaded. It only runs when called (e.g. on a button
 * click), never on mount. It resolves to the resulting status.
 */
function describeFailure(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return {
        status: 'denied',
        message: 'Microphone access was blocked. Allow it in your browser\'s site settings, then test again.',
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return { status: 'error', message: 'No microphone was found. Connect one and test again.' };
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return {
        status: 'error',
        message: 'Your microphone could not be started. Close other apps that may be using it and test again.',
      };
    default:
      return { status: 'error', message: 'The microphone check failed. Please test again.' };
  }
}

export function useMicrophoneCheck() {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const mountedRef = useRef(false);
  const requestIdRef = useRef(0); // ignores results from superseded or reset checks
  const inFlightRef = useRef(false);

  const checkMicrophone = useCallback(async () => {
    if (inFlightRef.current) return 'checking';

    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      const insecure = typeof window !== 'undefined' && window.isSecureContext === false;
      if (mountedRef.current) {
        setStatus('unsupported');
        setError(
          insecure
            ? 'Microphone access needs a secure connection (https or localhost).'
            : 'This browser does not support microphone access. Try a recent Chrome, Edge or Firefox.'
        );
      }
      return 'unsupported';
    }

    const requestId = ++requestIdRef.current;
    inFlightRef.current = true;
    if (mountedRef.current) {
      setStatus('checking');
      setError(null);
    }

    let stream = null;
    try {
      stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (err) {
      inFlightRef.current = false;
      const failure = describeFailure(err);
      if (mountedRef.current && requestId === requestIdRef.current) {
        setStatus(failure.status);
        setError(failure.message);
      }
      return failure.status;
    }

    // Permission confirmed: release the microphone right away, even if the screen is gone.
    stream.getTracks().forEach((track) => track.stop());
    inFlightRef.current = false;

    if (mountedRef.current && requestId === requestIdRef.current) {
      setStatus('granted');
      setError(null);
    }
    return 'granted';
  }, []);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    if (mountedRef.current) {
      setStatus('idle');
      setError(null);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true; // set here (not at init) so StrictMode's remount works
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  return { status, error, checkMicrophone, reset };
}
