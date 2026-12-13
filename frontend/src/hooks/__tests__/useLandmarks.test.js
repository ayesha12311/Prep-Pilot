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

    const nowSpy = vi.spyOn(window.performance, 'now').mockReturnValue(200);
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
    nowSpy.mockRestore();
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
    const nowSpy = vi.spyOn(window.performance, 'now').mockImplementation(() => fakeNow);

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

    fakeNow = 2200;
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
    nowSpy.mockRestore();
  });
});
