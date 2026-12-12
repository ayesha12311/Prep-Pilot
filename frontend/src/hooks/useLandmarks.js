import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const STATE_THROTTLE_MS = 150;

function computeBehavioralMetrics(face, previousNose) {
  if (!face || !face.length) {
    return {
      faceDetected: false,
      landmarkCount: 0,
      eyeContactPct: 0,
      headStability: 0,
      nosePoint: null,
    };
  }

  // Nose tip (#1) and outer eye corners (#33, #263) in normalized [0..1] image coords
  const nose = face[1] || face[0];
  const leftEye = face[33];
  const rightEye = face[263];

  let eyeContactPct = 85;
  if (nose && leftEye && rightEye) {
    const eyeMidX = (leftEye.x + rightEye.x) / 2;
    const eyeSpan = Math.max(0.01, Math.abs(rightEye.x - leftEye.x));
    const yawOffset = Math.abs(nose.x - eyeMidX) / eyeSpan;
    eyeContactPct = Math.max(0, Math.min(100, Math.round((1 - yawOffset * 1.4) * 100)));
  }

  let headStability = 95;
  if (previousNose && nose) {
    const delta = Math.hypot(nose.x - previousNose.x, nose.y - previousNose.y);
    headStability = Math.max(0, Math.min(100, Math.round((1 - delta * 8) * 100)));
  }

  return {
    faceDetected: true,
    landmarkCount: face.length,
    eyeContactPct,
    headStability,
    nosePoint: nose ? { x: nose.x, y: nose.y } : null,
  };
}

/**
 * useLandmarks — Person 3 (Task 6)
 *
 * Runs MediaPipe FaceLandmarker in the browser and emits numerical coordinates &
 * behavioral measurements only. Never captures or transmits raw video frames.
 */
export function useLandmarks(videoRef) {
  const landmarkerRef = useRef(null);
  const animationRef = useRef(null);
  const isMountedRef = useRef(true);
  const detectionEpochRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const lastEmitTimeRef = useRef(0);
  const previousNoseRef = useRef(null);

  const [isReady, setIsReady] = useState(false);
  const [landmarks, setLandmarks] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  const stopDetection = useCallback(() => {
    detectionEpochRef.current += 1;
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    previousNoseRef.current = null;
    if (isMountedRef.current) {
      setLandmarks(null);
      setMetrics(null);
    }
  }, []);

  const startDetection = useCallback(async () => {
    const myEpoch = ++detectionEpochRef.current;

    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }

    try {
      if (isMountedRef.current) {
        setError('');
      }

      if (!videoRef?.current) {
        if (isMountedRef.current) {
          setError('Camera video element is not available.');
        }
        return false;
      }

      if (!landmarkerRef.current) {
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);
        if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
          return false;
        }

        const instance = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
        });

        if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
          instance?.close?.();
          return false;
        }
        landmarkerRef.current = instance;
      }

      if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
        return false;
      }

      setIsReady(true);

      const detect = () => {
        if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
          return;
        }

        const video = videoRef.current;
        const landmarker = landmarkerRef.current;

        if (
          !video ||
          !landmarker ||
          video.readyState < 2 ||
          video.videoWidth === 0 ||
          video.videoHeight === 0
        ) {
          animationRef.current = requestAnimationFrame(detect);
          return;
        }

        try {
          const now = Math.max(performance.now(), lastFrameTimeRef.current + 1);
          lastFrameTimeRef.current = now;

          const result = landmarker.detectForVideo(video, now);
          const face = result?.faceLandmarks?.[0];

          if (
            lastEmitTimeRef.current === 0 ||
            now - lastEmitTimeRef.current >= STATE_THROTTLE_MS
          ) {
            lastEmitTimeRef.current = now;

            if (face?.length) {
              const numericData = face.map((point) => ({
                x: Number(point.x.toFixed(5)),
                y: Number(point.y.toFixed(5)),
                z: Number(point.z.toFixed(5)),
              }));
              const nextMetrics = computeBehavioralMetrics(
                numericData,
                previousNoseRef.current
              );
              previousNoseRef.current = nextMetrics.nosePoint;

              setLandmarks(numericData);
              setMetrics({
                faceDetected: true,
                landmarkCount: nextMetrics.landmarkCount,
                eyeContactPct: nextMetrics.eyeContactPct,
                headStability: nextMetrics.headStability,
                timestampMs: Math.round(now),
              });
            } else {
              previousNoseRef.current = null;
              setLandmarks(null);
              setMetrics({
                faceDetected: false,
                landmarkCount: 0,
                eyeContactPct: 0,
                headStability: 0,
                timestampMs: Math.round(now),
              });
            }
          }
        } catch {
          // Skip transient frame errors cleanly without crashing the loop
        }

        if (isMountedRef.current && detectionEpochRef.current === myEpoch) {
          animationRef.current = requestAnimationFrame(detect);
        }
      };

      detect();
      return true;
    } catch (err) {
      console.warn('[useLandmarks] Initialization failed:', err);
      if (isMountedRef.current && detectionEpochRef.current === myEpoch) {
        setError('Face landmark detection could not be started. Audio-only mode still works.');
        setIsReady(false);
      }
      return false;
    }
  }, [videoRef]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      detectionEpochRef.current += 1;
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      landmarkerRef.current?.close?.();
      landmarkerRef.current = null;
    };
  }, []);

  return {
    landmarks,
    metrics,
    isReady,
    error,
    startDetection,
    stopDetection,
  };
}

export default useLandmarks;
