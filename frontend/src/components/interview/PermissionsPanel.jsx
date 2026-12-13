import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';

function stopStreamTracks(stream) {
  if (!stream || typeof stream.getTracks !== 'function') return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks
    }
  }
}

function mapCameraError(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission denied. You can continue with audio only.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. You can continue with audio only.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera is currently in use by another app. You can continue with audio only.';
  }
  return 'Camera could not be started. You can continue with audio only.';
}

// `preview` fills its parent with a large webcam tile; the parent then drives the camera
// through the ref ({ enable, disable }) and follows it with `onStatusChange`.
function PermissionsPanel({
  preview = false,
  initiallyEnabled = false,
  videoRef: externalVideoRef,
  onCameraStream,
  onCameraDisabled,
  onStatusChange,
}, controlRef) {
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraLoading, setCameraLoading] = useState(false);

  const isMountedRef = useRef(true);
  const requestEpochRef = useRef(0);
  const requestInFlightRef = useRef(false);
  const streamRef = useRef(null);

  const disableCamera = useCallback(() => {
    requestEpochRef.current += 1;
    requestInFlightRef.current = false;
    if (streamRef.current) {
      stopStreamTracks(streamRef.current);
      streamRef.current = null;
    }
    if (isMountedRef.current) {
      setCameraEnabled(false);
      setCameraLoading(false);
    }
    if (typeof onCameraDisabled === 'function') onCameraDisabled();
  }, [onCameraDisabled]);

  const enableCamera = useCallback(async () => {
    if (requestInFlightRef.current || cameraEnabled) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError('Camera is not supported in this browser. You can continue with audio only.');
      return;
    }

    const myEpoch = ++requestEpochRef.current;
    requestInFlightRef.current = true;
    setCameraLoading(true);
    setCameraError('');

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
    } catch (error) {
      if (!isMountedRef.current || requestEpochRef.current !== myEpoch) {
        return;
      }
      requestInFlightRef.current = false;
      setCameraError(mapCameraError(error));
      setCameraEnabled(false);
      setCameraLoading(false);
      return;
    }

    if (!isMountedRef.current || requestEpochRef.current !== myEpoch) {
      stopStreamTracks(stream);
      return;
    }

    requestInFlightRef.current = false;
    streamRef.current = stream;
    setCameraEnabled(true);
    setCameraLoading(false);
    if (typeof onCameraStream === 'function') onCameraStream(stream);
  }, [cameraEnabled, onCameraStream]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      requestEpochRef.current += 1;
      requestInFlightRef.current = false;
      if (streamRef.current) {
        stopStreamTracks(streamRef.current);
        streamRef.current = null;
      }
    };
  }, []);

  const internalVideoRef = useRef(null);
  const videoRef = externalVideoRef || internalVideoRef;
  const initialRequest = useRef(initiallyEnabled);
  useEffect(() => {
    if (!initialRequest.current) return;
    const timer = setTimeout(() => {
      initialRequest.current = false;
      enableCamera();
    }, 0);
    return () => clearTimeout(timer);
  }, [enableCamera]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = streamRef.current;
    return () => { video.srcObject = null; };
  }, [cameraEnabled, preview]);

  useImperativeHandle(controlRef, () => ({ enable: enableCamera, disable: disableCamera }), [enableCamera, disableCamera]);

  useEffect(() => {
    onStatusChange?.({ enabled: cameraEnabled, loading: cameraLoading });
  }, [cameraEnabled, cameraLoading, onStatusChange]);

  if (preview) {
    return (
      <section aria-label="Interview permissions" className="absolute inset-0 grid place-items-center bg-slate-900 text-slate-200">
        {cameraEnabled ? (
          <video ref={videoRef} muted autoPlay playsInline aria-label="Your camera" className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        ) : (
          <div className="px-6 text-center">
            <p className="text-base font-semibold">{cameraLoading ? 'Requesting camera permission…' : 'Camera off'}</p>
            <p className="mt-1 text-xs text-slate-400">Your video stays in this browser.</p>
            {cameraError && <p role="alert" className="mt-3 text-sm font-medium text-rose-300">{cameraError}</p>}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Interview permissions"
      className="space-y-3 rounded-xl border border-theme-subtle bg-theme-inner p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-theme-primary">Interview permissions</h3>
          <p className="text-xs text-theme-secondary mt-0.5">
            Microphone access is handled separately when recording starts.
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
            cameraEnabled
              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              : 'bg-theme-surface text-theme-secondary border-theme-subtle'
          }`}
        >
          {cameraEnabled ? 'Camera: On' : 'Audio-only mode'}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {cameraEnabled ? (
          <button
            type="button"
            onClick={disableCamera}
            className="rounded-lg border border-theme-subtle bg-theme-surface px-3 py-1.5 text-xs font-semibold text-theme-primary hover:opacity-90 transition"
          >
            Turn camera off (use audio only)
          </button>
        ) : (
          <button
            type="button"
            onClick={enableCamera}
            disabled={cameraLoading}
            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition"
          >
            {cameraLoading ? 'Requesting permission...' : 'Allow camera (optional)'}
          </button>
        )}
      </div>

      <p className="text-xs text-theme-muted">
        Your video stays in this browser.
      </p>
      {cameraError && (
        <p role="alert" className="text-xs text-rose-400 font-medium">
          {cameraError}
        </p>
      )}
    </section>
  );
}

export default forwardRef(PermissionsPanel);
