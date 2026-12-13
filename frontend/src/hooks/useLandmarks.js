import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';

const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const STATE_THROTTLE_MS = 150;
const MIN_SHOULDER_VISIBILITY = 0.35;
const HAND_MOVEMENT_THRESHOLD = 0.018;

function isValidCoord(point) {
  return (
    point &&
    typeof point.x === 'number' &&
    Number.isFinite(point.x) &&
    typeof point.y === 'number' &&
    Number.isFinite(point.y) &&
    point.x >= 0 &&
    point.x <= 1 &&
    point.y >= 0 &&
    point.y <= 1
  );
}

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

function computeShoulderPosture(poseLandmarks, previousMidpoint) {
  const pose = poseLandmarks?.[0];
  const leftShoulder = pose?.[11];
  const rightShoulder = pose?.[12];

  if (!isValidCoord(leftShoulder) || !isValidCoord(rightShoulder)) {
    return { postureStability: null, shoulderMidpoint: null };
  }

  const leftVis = leftShoulder.visibility;
  const rightVis = rightShoulder.visibility;
  if (
    (typeof leftVis === 'number' && leftVis < MIN_SHOULDER_VISIBILITY) ||
    (typeof rightVis === 'number' && rightVis < MIN_SHOULDER_VISIBILITY)
  ) {
    return { postureStability: null, shoulderMidpoint: null };
  }

  const shoulderSpan = Math.abs(rightShoulder.x - leftShoulder.x);
  if (shoulderSpan < 0.04) {
    return { postureStability: null, shoulderMidpoint: null };
  }

  const tiltRatio = Math.abs(leftShoulder.y - rightShoulder.y) / shoulderSpan;
  const alignmentScore = Math.max(0, 100 - tiltRatio * 140);

  const midpoint = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2,
  };

  let swayScore = 100;
  if (previousMidpoint) {
    const delta = Math.hypot(midpoint.x - previousMidpoint.x, midpoint.y - previousMidpoint.y);
    swayScore = Math.max(0, 100 - delta * 450);
  }

  return {
    postureStability: Math.max(0, Math.min(100, Math.round(alignmentScore * 0.6 + swayScore * 0.4))),
    shoulderMidpoint: midpoint,
  };
}

function updateHandGestureTracker(handLandmarks, tracker, nowMs) {
  if (!Array.isArray(handLandmarks) || handLandmarks.length === 0) {
    tracker.previousCenters = [];
    return tracker.seenCount > 0 && tracker.firstSeenMs !== null
      ? computeGestureRate(tracker.movementEvents, tracker.firstSeenMs, nowMs)
      : null;
  }

  const centers = handLandmarks
    .map((hand) => hand?.[9] || hand?.[0])
    .filter(isValidCoord)
    .map((pt) => ({ x: pt.x, y: pt.y }));

  if (centers.length === 0) {
    tracker.previousCenters = [];
    return tracker.seenCount > 0 && tracker.firstSeenMs !== null
      ? computeGestureRate(tracker.movementEvents, tracker.firstSeenMs, nowMs)
      : null;
  }

  if (tracker.firstSeenMs === null) {
    tracker.firstSeenMs = nowMs;
  }
  tracker.seenCount += 1;

  if (tracker.previousCenters.length > 0) {
    const count = Math.min(centers.length, tracker.previousCenters.length);
    let moved = false;
    for (let i = 0; i < count; i += 1) {
      const dist = Math.hypot(
        centers[i].x - tracker.previousCenters[i].x,
        centers[i].y - tracker.previousCenters[i].y
      );
      if (dist >= HAND_MOVEMENT_THRESHOLD) {
        moved = true;
        break;
      }
    }
    if (moved) {
      tracker.movementEvents += 1;
    }
  }
  tracker.previousCenters = centers;
  return computeGestureRate(tracker.movementEvents, tracker.firstSeenMs, nowMs);
}

function computeGestureRate(events, firstSeenMs, nowMs) {
  const elapsedMin = Math.max(1 / 60, (nowMs - firstSeenMs) / 60000);
  return Number((events / elapsedMin).toFixed(1));
}

/**
 * useLandmarks — Person 3 (Task 6 + Shoulder/Hand tracking)
 *
 * Runs MediaPipe FaceLandmarker (and optional PoseLandmarker / HandLandmarker
 * when supported) in the browser and emits numerical coordinates & behavioral
 * measurements only. Never captures or transmits raw video frames, and leaves
 * postureStability / gestureFrequency null when unavailable.
 */
export function useLandmarks(videoRef) {
  const landmarkerRef = useRef(null);
  const poseLandmarkerRef = useRef(null);
  const handLandmarkerRef = useRef(null);
  const visionRef = useRef(null);
  const auxiliaryLoadingRef = useRef(false);
  const animationRef = useRef(null);
  const isMountedRef = useRef(true);
  const detectionEpochRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const lastEmitTimeRef = useRef(0);
  const previousNoseRef = useRef(null);
  const previousShoulderRef = useRef(null);
  const handTrackerRef = useRef({
    firstSeenMs: null,
    seenCount: 0,
    movementEvents: 0,
    previousCenters: [],
  });

  const [isReady, setIsReady] = useState(false);
  const [landmarks, setLandmarks] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  const resetTrackingState = useCallback(() => {
    previousNoseRef.current = null;
    previousShoulderRef.current = null;
    handTrackerRef.current = {
      firstSeenMs: null,
      seenCount: 0,
      movementEvents: 0,
      previousCenters: [],
    };
  }, []);

  const stopDetection = useCallback(() => {
    detectionEpochRef.current += 1;
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    resetTrackingState();
    if (isMountedRef.current) {
      setLandmarks(null);
      setMetrics(null);
    }
  }, [resetTrackingState]);

  const loadAuxiliaryTrackers = useCallback((vision, epoch) => {
    if (auxiliaryLoadingRef.current || !vision) return;
    auxiliaryLoadingRef.current = true;

    const tasks = [];
    if (!poseLandmarkerRef.current && typeof PoseLandmarker?.createFromOptions === 'function') {
      tasks.push(
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        })
          .then((instance) => {
            if (!isMountedRef.current || detectionEpochRef.current !== epoch) {
              instance?.close?.();
              return;
            }
            poseLandmarkerRef.current = instance;
          })
          .catch(() => {
            // Optional shoulder tracking unavailable; keep postureStability null
          })
      );
    }

    if (!handLandmarkerRef.current && typeof HandLandmarker?.createFromOptions === 'function') {
      tasks.push(
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        })
          .then((instance) => {
            if (!isMountedRef.current || detectionEpochRef.current !== epoch) {
              instance?.close?.();
              return;
            }
            handLandmarkerRef.current = instance;
          })
          .catch(() => {
            // Optional hand tracking unavailable; keep gestureFrequency null
          })
      );
    }

    if (tasks.length === 0) {
      auxiliaryLoadingRef.current = false;
      return;
    }

    Promise.allSettled(tasks).finally(() => {
      auxiliaryLoadingRef.current = false;
    });
  }, []);

  const startDetection = useCallback(async () => {
    const myEpoch = ++detectionEpochRef.current;

    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    resetTrackingState();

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
        const vision = visionRef.current || (await FilesetResolver.forVisionTasks(WASM_URL));
        if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
          return false;
        }
        visionRef.current = vision;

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

      loadAuxiliaryTrackers(visionRef.current, myEpoch);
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

          if (
            lastEmitTimeRef.current === 0 ||
            now - lastEmitTimeRef.current >= STATE_THROTTLE_MS
          ) {
            lastEmitTimeRef.current = now;

            const result = landmarker.detectForVideo(video, now);
            const face = result?.faceLandmarks?.[0];

            let postureStability = null;
            if (poseLandmarkerRef.current) {
              try {
                const poseRes = poseLandmarkerRef.current.detectForVideo(video, now);
                const posture = computeShoulderPosture(
                  poseRes?.landmarks,
                  previousShoulderRef.current
                );
                previousShoulderRef.current = posture.shoulderMidpoint;
                postureStability = posture.postureStability;
              } catch {
                postureStability = null;
              }
            }

            let gestureFrequency = null;
            let handsDetected = 0;
            if (handLandmarkerRef.current) {
              try {
                const handRes = handLandmarkerRef.current.detectForVideo(video, now);
                const hands = handRes?.landmarks || [];
                handsDetected = hands.length;
                gestureFrequency = updateHandGestureTracker(hands, handTrackerRef.current, now);
              } catch {
                gestureFrequency = null;
              }
            }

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
                postureStability,
                gestureFrequency,
                handsDetected,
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
                postureStability,
                gestureFrequency,
                handsDetected,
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
  }, [loadAuxiliaryTrackers, resetTrackingState, videoRef]);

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
      poseLandmarkerRef.current?.close?.();
      poseLandmarkerRef.current = null;
      handLandmarkerRef.current?.close?.();
      handLandmarkerRef.current = null;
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
