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
const POSE_THROTTLE_MS = 450; // Run shoulder pose at ~1/3 of the 150ms face cadence.
const HAND_THROTTLE_MS = 200; // Subsample hands (every ~300ms on 150ms face ticks).
const MAX_FRAME_INFERENCE_MS = 25; // Defer remaining auxiliary CPU work if frame budget is spent.
const MIN_SHOULDER_VISIBILITY = 0.35;
const HAND_MOVEMENT_THRESHOLD = 0.018;
// A burst ends only when the hands were seen resting: at least this long since
// the last movement, and in at least this many samples. The sample count stops a
// slow device's long frame gaps from looking like rest.
const GESTURE_REST_MS = 750;
const MIN_REST_SAMPLES = 2;
// A hand that would have jumped further than this between samples is not the same hand.
const MAX_HAND_MATCH_DISTANCE = 0.3;
// No rate is reported until the hands have been observed for this long.
const MIN_GESTURE_WINDOW_MS = 5000;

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

function createHandTracker() {
  return {
    firstSeenMs: null,
    lastMovementMs: null,
    restSamples: 0,
    movementEvents: 0,
    previousCenters: [],
  };
}

/**
 * Pairs hands between two samples one-to-one, closest pairs first, and returns
 * the distance of each pair. A hand left without a partner (one that just
 * appeared, or jumped too far) has no known movement: it is only a new baseline.
 */
function matchHandDistances(previous, current) {
  const pairs = previous
    .flatMap((from, i) =>
      current.map((to, j) => ({ i, j, distance: Math.hypot(to.x - from.x, to.y - from.y) }))
    )
    .filter((pair) => pair.distance <= MAX_HAND_MATCH_DISTANCE)
    .sort((a, b) => a.distance - b.distance);

  const usedPrevious = new Set();
  const usedCurrent = new Set();
  const distances = [];
  for (const { i, j, distance } of pairs) {
    if (!usedPrevious.has(i) && !usedCurrent.has(j)) {
      usedPrevious.add(i);
      usedCurrent.add(j);
      distances.push(distance);
    }
  }
  return distances;
}

/**
 * Counts bursts of hand movement, not classified gestures: continuous movement
 * is one event until the hands are seen resting. Returns bursts per minute since
 * a hand was first seen, or null while there is too little data.
 */
function updateHandGestureTracker(handLandmarks, tracker, nowMs) {
  const centers = (Array.isArray(handLandmarks) ? handLandmarks : [])
    .map((hand) => hand?.[9] || hand?.[0])
    .filter(isValidCoord)
    .map((pt) => ({ x: pt.x, y: pt.y }));

  if (centers.length > 0 && tracker.firstSeenMs === null) {
    tracker.firstSeenMs = nowMs;
  }

  const distances = matchHandDistances(tracker.previousCenters, centers);
  if (distances.some((distance) => distance >= HAND_MOVEMENT_THRESHOLD)) {
    const rested =
      tracker.restSamples >= MIN_REST_SAMPLES &&
      nowMs - tracker.lastMovementMs >= GESTURE_REST_MS;
    if (tracker.lastMovementMs === null || rested) {
      tracker.movementEvents += 1;
    }
    tracker.lastMovementMs = nowMs;
    tracker.restSamples = 0;
  } else if (centers.length === 0 || distances.length > 0) {
    // Hands gone or seen still. A hand with no partner tells us neither.
    tracker.restSamples += 1;
  }
  // Emptied when the hands disappear, so reappearing elsewhere is not movement.
  tracker.previousCenters = centers;

  return computeGestureRate(tracker.movementEvents, tracker.firstSeenMs, nowMs);
}

function computeGestureRate(events, firstSeenMs, nowMs) {
  if (firstSeenMs === null || nowMs - firstSeenMs < MIN_GESTURE_WINDOW_MS) return null;
  return Number((events / ((nowMs - firstSeenMs) / 60000)).toFixed(1));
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
  const visionPendingRef = useRef(null);
  const landmarkerPendingRef = useRef(null);
  const posePendingRef = useRef(null);
  const handPendingRef = useRef(null);
  const animationRef = useRef(null);
  const isMountedRef = useRef(true);
  const detectionEpochRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const lastEmitTimeRef = useRef(0);
  const lastPoseTimeRef = useRef(0);
  const lastHandTimeRef = useRef(0);
  const lastPostureStabilityRef = useRef(null);
  const lastGestureFrequencyRef = useRef(null);
  const lastHandsDetectedRef = useRef(0);
  const poseSkipsRef = useRef(0);
  const handSkipsRef = useRef(0);
  const previousNoseRef = useRef(null);
  const previousShoulderRef = useRef(null);
  const handTrackerRef = useRef(createHandTracker());

  const [isReady, setIsReady] = useState(false);
  const [landmarks, setLandmarks] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');

  const resetTrackingState = useCallback(() => {
    previousNoseRef.current = null;
    previousShoulderRef.current = null;
    handTrackerRef.current = createHandTracker();
    lastEmitTimeRef.current = 0;
    lastPoseTimeRef.current = 0;
    lastHandTimeRef.current = 0;
    lastPostureStabilityRef.current = null;
    lastGestureFrequencyRef.current = null;
    lastHandsDetectedRef.current = 0;
    poseSkipsRef.current = 0;
    handSkipsRef.current = 0;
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

  // One load per model. A load that outlives a camera off/on is shared and kept,
  // because model instances are reusable; it is only discarded after unmount.
  const loadOnce = useCallback((instanceRef, pendingRef, create) => {
    if (instanceRef.current) return Promise.resolve(instanceRef.current);
    if (!pendingRef.current) {
      pendingRef.current = (async () => create())()
        .then((instance) => {
          if (!isMountedRef.current) {
            instance?.close?.();
            return null;
          }
          instanceRef.current = instance;
          return instance;
        })
        .finally(() => {
          pendingRef.current = null; // a failed load can be retried
        });
    }
    return pendingRef.current;
  }, []);

  const loadAuxiliaryTrackers = useCallback((vision) => {
    if (!vision) return;

    if (typeof PoseLandmarker?.createFromOptions === 'function') {
      loadOnce(poseLandmarkerRef, posePendingRef, () =>
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        })
      ).catch(() => {
        // Optional shoulder tracking unavailable; keep postureStability null
      });
    }

    if (typeof HandLandmarker?.createFromOptions === 'function') {
      loadOnce(handLandmarkerRef, handPendingRef, () =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        })
      ).catch(() => {
        // Optional hand tracking unavailable; keep gestureFrequency null
      });
    }
  }, [loadOnce]);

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
        const vision = await loadOnce(visionRef, visionPendingRef, () =>
          FilesetResolver.forVisionTasks(WASM_URL)
        );
        if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
          return false;
        }

        await loadOnce(landmarkerRef, landmarkerPendingRef, () =>
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numFaces: 1,
          })
        );
      }

      if (!isMountedRef.current || detectionEpochRef.current !== myEpoch) {
        return false;
      }

      loadAuxiliaryTrackers(visionRef.current);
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

            const frameWorkStart = performance.now();
            let result;
            try {
              result = landmarker.detectForVideo(video, now);
            } catch (detectorError) {
              // A broken detector is not the same as an empty frame: eye contact is unknown.
              setLandmarks(null);
              setMetrics({
                faceDetected: false,
                detectorFailed: true,
                landmarkCount: 0,
                eyeContactPct: null,
                headStability: 0,
                postureStability: null,
                gestureFrequency: null,
                handsDetected: 0,
                timestampMs: Math.round(now),
              });
              throw detectorError;
            }
            const face = result?.faceLandmarks?.[0];

            // Subsample shoulder pose (~450ms) and hand gestures (>=200ms) and guard
            // auxiliary CPU work with a frame budget + bounded deferral to prevent starvation.
            let postureStability = lastPostureStabilityRef.current;
            let poseRanThisFrame = false;
            const poseDue =
              lastPoseTimeRef.current === 0 ||
              now - lastPoseTimeRef.current >= POSE_THROTTLE_MS;
            if (poseLandmarkerRef.current && poseDue) {
              const withinBudget =
                performance.now() - frameWorkStart < MAX_FRAME_INFERENCE_MS;
              if (withinBudget || poseSkipsRef.current >= 1) {
                poseSkipsRef.current = 0;
                poseRanThisFrame = true;
                try {
                  const poseRes = poseLandmarkerRef.current.detectForVideo(video, now);
                  const posture = computeShoulderPosture(
                    poseRes?.landmarks,
                    previousShoulderRef.current
                  );
                  previousShoulderRef.current = posture.shoulderMidpoint;
                  postureStability = posture.postureStability;
                  lastPostureStabilityRef.current = postureStability;
                } catch {
                  postureStability = null;
                  lastPostureStabilityRef.current = null;
                } finally {
                  lastPoseTimeRef.current = now;
                }
              } else {
                poseSkipsRef.current += 1;
              }
            }

            let gestureFrequency = lastGestureFrequencyRef.current;
            let handsDetected = lastHandsDetectedRef.current;
            const handDue =
              lastHandTimeRef.current === 0 ||
              now - lastHandTimeRef.current >= HAND_THROTTLE_MS;
            if (handLandmarkerRef.current && handDue) {
              const withinBudget =
                performance.now() - frameWorkStart < MAX_FRAME_INFERENCE_MS;
              if (withinBudget || (!poseRanThisFrame && handSkipsRef.current >= 2)) {
                handSkipsRef.current = 0;
                try {
                  const handRes = handLandmarkerRef.current.detectForVideo(video, now);
                  const hands = handRes?.landmarks || [];
                  handsDetected = hands.length;
                  gestureFrequency = updateHandGestureTracker(hands, handTrackerRef.current, now);
                  lastHandsDetectedRef.current = handsDetected;
                  lastGestureFrequencyRef.current = gestureFrequency;
                } catch {
                  gestureFrequency = null;
                  lastGestureFrequencyRef.current = null;
                } finally {
                  lastHandTimeRef.current = now;
                }
              } else {
                handSkipsRef.current += 1;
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
        setLandmarks(null);
        setMetrics({
          faceDetected: false,
          detectorFailed: true,
          landmarkCount: 0,
          eyeContactPct: null,
          headStability: null,
          postureStability: null,
          gestureFrequency: null,
          handsDetected: 0,
          timestampMs: Math.round(performance.now()),
        });
      }
      return false;
    }
  }, [loadAuxiliaryTrackers, loadOnce, resetTrackingState, videoRef]);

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
