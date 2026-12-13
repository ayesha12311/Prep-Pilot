import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const {
  mockClose,
  mockPoseClose,
  mockHandClose,
  mockDetectForVideo,
  mockPoseDetect,
  mockHandDetect,
} = vi.hoisted(() => ({
  mockClose: vi.fn(),
  mockPoseClose: vi.fn(),
  mockHandClose: vi.fn(),
  mockDetectForVideo: vi.fn(() => ({
    faceLandmarks: [
      [
        { x: 0.5, y: 0.5, z: -0.02 },
        { x: 0.51, y: 0.52, z: -0.03 },
      ],
    ],
  })),
  mockPoseDetect: vi.fn(() => ({ landmarks: [] })),
  mockHandDetect: vi.fn(() => ({ landmarks: [] })),
}));

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: vi.fn().mockResolvedValue({}),
  },
  FaceLandmarker: {
    createFromOptions: vi.fn().mockResolvedValue({
      detectForVideo: mockDetectForVideo,
      close: mockClose,
    }),
  },
  PoseLandmarker: {
    createFromOptions: vi.fn().mockResolvedValue({
      detectForVideo: mockPoseDetect,
      close: mockPoseClose,
    }),
  },
  HandLandmarker: {
    createFromOptions: vi.fn().mockResolvedValue({
      detectForVideo: mockHandDetect,
      close: mockHandClose,
    }),
  },
}));

import {
  FilesetResolver,
  FaceLandmarker,
  PoseLandmarker,
  HandLandmarker,
} from '@mediapipe/tasks-vision';
import { useLandmarks } from '../useLandmarks';

describe('useLandmarks', () => {
  let originalRaf;
  let originalCaf;
  let rafCallbacks;
  let nowSpy;

  // Every clock mock goes through here so that afterEach restores it, even after a failure.
  const mockNow = (now) => {
    nowSpy = vi.spyOn(window.performance, 'now').mockImplementation(now);
  };

  beforeEach(() => {
    rafCallbacks = [];
    originalRaf = window.requestAnimationFrame;
    originalCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    window.cancelAnimationFrame = vi.fn();

    mockClose.mockClear();
    mockPoseClose.mockClear();
    mockHandClose.mockClear();

    mockDetectForVideo.mockReset();
    mockDetectForVideo.mockReturnValue({
      faceLandmarks: [
        [
          { x: 0.5, y: 0.5, z: -0.02 },
          { x: 0.51, y: 0.52, z: -0.03 },
        ],
      ],
    });
    mockPoseDetect.mockReset();
    mockPoseDetect.mockReturnValue({ landmarks: [] });
    mockHandDetect.mockReset();
    mockHandDetect.mockReturnValue({ landmarks: [] });

    FilesetResolver.forVisionTasks.mockResolvedValue({});
    FaceLandmarker.createFromOptions.mockResolvedValue({
      detectForVideo: mockDetectForVideo,
      close: mockClose,
    });
    PoseLandmarker.createFromOptions.mockResolvedValue({
      detectForVideo: mockPoseDetect,
      close: mockPoseClose,
    });
    HandLandmarker.createFromOptions.mockResolvedValue({
      detectForVideo: mockHandDetect,
      close: mockHandClose,
    });
  });

  afterEach(() => {
    nowSpy?.mockRestore();
    nowSpy = undefined;
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCaf;
  });

  it('sets an error when video element is missing', async () => {
    const videoRef = { current: null };
    const { result } = renderHook(() => useLandmarks(videoRef));

    await act(async () => {
      const ok = await result.current.startDetection();
      expect(ok).toBe(false);
    });
    expect(result.current.error).toContain('Camera video element');
  });

  it('extracts numeric-only landmark coordinates and leaves shoulder/hand metrics null when unavailable', async () => {
    const videoRef = {
      current: { readyState: 4, videoWidth: 640, videoHeight: 480 },
    };

    mockNow(() => 200);
    const { result, unmount } = renderHook(() => useLandmarks(videoRef));

    await act(async () => {
      const ok = await result.current.startDetection();
      expect(ok).toBe(true);
    });

    expect(result.current.isReady).toBe(true);
    expect(Array.isArray(result.current.landmarks)).toBe(true);
    expect(result.current.landmarks[0]).toEqual({ x: 0.5, y: 0.5, z: -0.02 });
    expect(typeof result.current.metrics.eyeContactPct).toBe('number');
    expect(typeof result.current.metrics.headStability).toBe('number');
    expect(result.current.metrics.postureStability).toBeNull();
    expect(result.current.metrics.gestureFrequency).toBeNull();

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it('computes numerical shoulder posture and hand gesture metrics and closes all trackers on unmount', async () => {
    const videoRef = {
      current: { readyState: 4, videoWidth: 640, videoHeight: 480 },
    };

    const poseRow = Array.from({ length: 13 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    poseRow[11] = { x: 0.35, y: 0.65, visibility: 0.95 };
    poseRow[12] = { x: 0.65, y: 0.65, visibility: 0.95 };
    mockPoseDetect.mockReturnValue({ landmarks: [poseRow] });

    const handFrame1 = Array.from({ length: 10 }, () => ({ x: 0.3, y: 0.7 }));
    const handFrame2 = Array.from({ length: 10 }, () => ({ x: 0.45, y: 0.5 }));
    mockHandDetect
      .mockReturnValueOnce({ landmarks: [handFrame1] })
      .mockReturnValue({ landmarks: [handFrame2] });

    let fakeNow = 1000;
    mockNow(() => fakeNow);

    const { result, unmount } = renderHook(() => useLandmarks(videoRef));

    await act(async () => {
      const ok = await result.current.startDetection();
      expect(ok).toBe(true);
      await Promise.resolve();
    });

    fakeNow = 2000;
    act(() => {
      rafCallbacks[rafCallbacks.length - 1]?.();
    });

    fakeNow = 7000;
    act(() => {
      rafCallbacks[rafCallbacks.length - 1]?.();
    });

    expect(result.current.metrics.postureStability).toBe(100);
    expect(typeof result.current.metrics.gestureFrequency).toBe('number');
    expect(result.current.metrics.gestureFrequency).toBeGreaterThan(0);

    unmount();
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockPoseClose).toHaveBeenCalledTimes(1);
    expect(mockHandClose).toHaveBeenCalledTimes(1);
  });

  const video = { readyState: 4, videoWidth: 640, videoHeight: 480 };
  const hand = (x, y = 0.5) => Array.from({ length: 10 }, () => ({ x, y }));

  function deferred() {
    let resolve;
    const promise = new Promise((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  const flush = () => act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

  // Starts detection on a fake clock and returns a helper that runs one frame at time t.
  async function startWithClock() {
    let now = 1000;
    mockNow(() => now);
    const videoRef = { current: video };
    const hook = renderHook(() => useLandmarks(videoRef));
    await act(async () => {
      await hook.result.current.startDetection();
    });
    await flush();
    const frame = (t) => {
      now = t;
      act(() => {
        rafCallbacks[rafCallbacks.length - 1]?.();
      });
    };
    return { ...hook, frame };
  }

  it('shares in-flight pose and hand loads across a camera off/on and keeps the models', async () => {
    const pose = deferred();
    const hands = deferred();
    PoseLandmarker.createFromOptions.mockClear().mockReturnValue(pose.promise);
    HandLandmarker.createFromOptions.mockClear().mockReturnValue(hands.promise);
    const poseRow = Array.from({ length: 13 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    poseRow[11] = { x: 0.35, y: 0.65, visibility: 0.95 };
    poseRow[12] = { x: 0.65, y: 0.65, visibility: 0.95 };
    mockPoseDetect.mockReturnValue({ landmarks: [poseRow] });

    const { result, unmount, frame } = await startWithClock();
    act(() => result.current.stopDetection());
    await act(async () => {
      await result.current.startDetection();
    });

    pose.resolve({ detectForVideo: mockPoseDetect, close: mockPoseClose });
    hands.resolve({ detectForVideo: mockHandDetect, close: mockHandClose });
    await flush();
    frame(2000);

    expect(PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(1);
    expect(HandLandmarker.createFromOptions).toHaveBeenCalledTimes(1);
    expect(mockPoseClose).not.toHaveBeenCalled();
    expect(mockHandClose).not.toHaveBeenCalled();
    expect(result.current.metrics.postureStability).toBe(100);
    unmount();
    expect(mockPoseClose).toHaveBeenCalledTimes(1);
    expect(mockHandClose).toHaveBeenCalledTimes(1);
  });

  it('creates one face model when the camera is toggled during its load', async () => {
    const face = deferred();
    FaceLandmarker.createFromOptions.mockClear().mockReturnValue(face.promise);
    const videoRef = { current: video };
    const { result, unmount } = renderHook(() => useLandmarks(videoRef));

    let first;
    let second;
    await act(async () => {
      first = result.current.startDetection();
    });
    act(() => result.current.stopDetection());
    await act(async () => {
      second = result.current.startDetection();
    });
    await act(async () => {
      face.resolve({ detectForVideo: mockDetectForVideo, close: mockClose });
      expect(await first).toBe(false);
      expect(await second).toBe(true);
    });

    expect(FaceLandmarker.createFromOptions).toHaveBeenCalledTimes(1);
    expect(mockClose).not.toHaveBeenCalled();
    unmount();
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it('closes models that finish loading after unmount', async () => {
    const pose = deferred();
    PoseLandmarker.createFromOptions.mockReturnValue(pose.promise);
    const { unmount } = await startWithClock();

    unmount();
    pose.resolve({ detectForVideo: mockPoseDetect, close: mockPoseClose });
    await flush();

    expect(mockPoseClose).toHaveBeenCalledTimes(1);
  });

  it('retries an optional model that failed to load on the next activation', async () => {
    PoseLandmarker.createFromOptions.mockClear().mockRejectedValueOnce(new Error('offline'));
    const { result, unmount } = await startWithClock();

    await act(async () => {
      await result.current.startDetection();
    });
    await flush();

    expect(PoseLandmarker.createFromOptions).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('counts continuous movement as one event and reports nothing for the first 5 seconds', async () => {
    let t = 1000;
    mockHandDetect.mockImplementation(() => ({
      landmarks: [hand(0.5 + 0.2 * Math.sin((2 * Math.PI * (t - 1000)) / 2000))],
    }));
    const { result, unmount, frame } = await startWithClock();

    for (t = 1150; t < 6000; t += 150) frame(t);
    expect(result.current.metrics.gestureFrequency).toBeNull();
    for (; t <= 13000; t += 150) frame(t);

    // One burst over 11.85 s (first hand seen at 1150, last frame at 13000).
    expect(result.current.metrics.gestureFrequency).toBe(5.1);
    unmount();
  });

  it('counts bursts separated by rest, ignoring disappearance and reappearance', async () => {
    let hands = [hand(0.3)];
    mockHandDetect.mockImplementation(() => ({ landmarks: hands }));
    const { result, unmount, frame } = await startWithClock();

    frame(1200); // first sight of the hand
    hands = [hand(0.4)];
    frame(1400); // first burst
    frame(1600);
    hands = [];
    frame(1800); // hand lost
    hands = [hand(0.8)];
    frame(3000); // back somewhere else: not movement
    hands = [hand(0.7)];
    frame(3200); // second burst
    frame(7200);

    expect(result.current.metrics.gestureFrequency).toBe(20); // 2 events in 6 s
    unmount();
  });

  it('keeps gesture and posture null when no hands or pose are found', async () => {
    const { result, unmount, frame } = await startWithClock();
    frame(8000);

    expect(result.current.metrics.gestureFrequency).toBeNull();
    expect(result.current.metrics.postureStability).toBeNull();
    unmount();
  });

  // Feeds one set of hands per 200 ms sample, then returns the rate after 6 s of observation.
  async function gestureRateFor(samples) {
    let hands = [];
    mockHandDetect.mockImplementation(() => ({ landmarks: hands }));
    const { result, unmount, frame } = await startWithClock();
    samples.forEach((sample, i) => {
      hands = sample;
      frame(1200 + i * 200);
    });
    frame(7200);
    const rate = result.current.metrics.gestureFrequency;
    unmount();
    return rate;
  }

  const left = hand(0.3);
  const right = hand(0.7);
  const repeat = (pattern) => Array.from({ length: 4 }, () => pattern).flat();

  it.each([
    ['the second hand comes and goes', repeat([[left], [left], [left, right], [left], [left]])],
    ['the first hand comes and goes', repeat([[left, right], [left, right], [right], [right], [right]])],
    ['the two hands are reported in swapped order', repeat([[left, right], [right, left], [left, right], [right, left], [left]])],
    ['one hand replaces the other far away', repeat([[left], [left], [left], [right], [right]])],
  ])('counts no movement for still hands when %s', async (_, samples) => {
    expect(await gestureRateFor(samples)).toBe(0);
  });

  it('still counts a moving hand while a still second hand appears', async () => {
    const samples = [[left], [hand(0.35)], [hand(0.4), right], [hand(0.45), right]];

    expect(await gestureRateFor(samples)).toBe(10); // 1 burst in 6 s
  });

  it('counts a second hand once it has a previous position and then moves', async () => {
    const samples = [[left], [left, right], [left, hand(0.8)]];

    expect(await gestureRateFor(samples)).toBe(10);
  });

  it('counts no movement when a hand disappears and reappears elsewhere', async () => {
    const samples = [[left], [left], [], [hand(0.45)], [hand(0.45)]];

    expect(await gestureRateFor(samples)).toBe(0);
  });

  // Feeds hands at uneven intervals. gaps[i] is the time before sample i + 1.
  async function burstsFor(samples, gaps) {
    let hands = samples[0];
    mockHandDetect.mockImplementation(() => ({ landmarks: hands }));
    const { result, unmount, frame } = await startWithClock();
    let time = 1200;
    frame(time);
    samples.slice(1).forEach((sample, i) => {
      hands = sample;
      time += gaps[i % gaps.length];
      frame(time);
    });
    const rate = result.current.metrics.gestureFrequency;
    unmount();
    // Turn the per-minute rate back into a number of bursts.
    return Math.round((rate * (time - 1200)) / 60000);
  }

  const low = [hand(0.4)];
  const high = [hand(0.6)];
  const waving = (count) => Array.from({ length: count }, (_, i) => (i % 2 ? high : low));
  const resting = (count) => Array.from({ length: count }, () => low);

  it.each([
    ['every 700 ms', [700]],
    ['every 800 ms', [800]],
    ['at irregular intervals', [200, 900, 150, 1600, 400, 800]],
  ])('counts continuous movement as one burst with samples %s', async (_, gaps) => {
    expect(await burstsFor(waving(14), gaps)).toBe(1);
  });

  it('does not split a slow burst on a single still sample at a turnaround', async () => {
    const samples = [low, high, low, low, high, low, high, high, low, high];

    expect(await burstsFor(samples, [800])).toBe(1);
  });

  it('does not split a slow burst when the hand is missed for one sample', async () => {
    const samples = [low, high, low, high, [], low, high, low, high];

    expect(await burstsFor(samples, [800])).toBe(1);
  });

  it.each([
    ['every 200 ms', 200, 6],
    ['every 800 ms', 800, 3],
  ])('counts two bursts separated by a real rest with samples %s', async (_, gap, rest) => {
    const samples = [...waving(8), ...resting(rest), high, ...waving(8)];

    expect(await burstsFor([...samples, ...resting(20)], [gap])).toBe(2);
  });

  it.each([
    ['every 700 ms', [700]],
    ['every 800 ms', [800]],
    ['at irregular intervals', [200, 900, 150, 1600, 400, 800]],
  ])('counts nothing for a stationary hand with samples %s', async (_, gaps) => {
    expect(await burstsFor(resting(30), gaps)).toBe(0);
  });

  it('reports zero eye contact for a frame with no face, without flagging a failure', async () => {
    mockDetectForVideo.mockReturnValue({ faceLandmarks: [] });
    const { result, unmount, frame } = await startWithClock();
    frame(1200);

    expect(result.current.metrics.faceDetected).toBe(false);
    expect(result.current.metrics.eyeContactPct).toBe(0);
    expect(result.current.metrics.detectorFailed).toBeUndefined();
    unmount();
  });

  it('reports null eye contact when the face detector throws, and keeps running', async () => {
    const { result, unmount, frame } = await startWithClock();
    mockDetectForVideo.mockImplementation(() => {
      throw new Error('detector crashed');
    });
    frame(1200);

    expect(result.current.metrics.detectorFailed).toBe(true);
    expect(result.current.metrics.eyeContactPct).toBeNull();
    expect(result.current.landmarks).toBeNull();

    mockDetectForVideo.mockReturnValue({ faceLandmarks: [] });
    frame(1400);
    expect(result.current.metrics.eyeContactPct).toBe(0);
    unmount();
  });

  it('emits detectorFailed: true and eyeContactPct: null when detector initialization fails', async () => {
    FilesetResolver.forVisionTasks.mockRejectedValueOnce(new Error('WASM load failed'));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const videoRef = { current: video };
    const { result } = renderHook(() => useLandmarks(videoRef));

    await act(async () => {
      const ok = await result.current.startDetection();
      expect(ok).toBe(false);
    });

    expect(result.current.isReady).toBe(false);
    expect(result.current.landmarks).toBeNull();
    expect(result.current.metrics).toMatchObject({
      faceDetected: false,
      detectorFailed: true,
      landmarkCount: 0,
      eyeContactPct: null,
    });
    expect(result.current.error).toContain('Audio-only mode still works');

    warnSpy.mockRestore();
  });
});
