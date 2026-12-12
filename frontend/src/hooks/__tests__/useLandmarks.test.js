import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const { mockClose, mockDetectForVideo } = vi.hoisted(() => ({
  mockClose: vi.fn(),
  mockDetectForVideo: vi.fn(() => ({
    faceLandmarks: [
      [
        { x: 0.5, y: 0.5, z: -0.02 },
        { x: 0.51, y: 0.52, z: -0.03 },
      ],
    ],
  })),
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
}));

import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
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
    mockDetectForVideo.mockReset();
    mockDetectForVideo.mockReturnValue({
      faceLandmarks: [
        [
          { x: 0.5, y: 0.5, z: -0.02 },
          { x: 0.51, y: 0.52, z: -0.03 },
        ],
      ],
    });
    FilesetResolver.forVisionTasks.mockResolvedValue({});
    FaceLandmarker.createFromOptions.mockResolvedValue({
      detectForVideo: mockDetectForVideo,
      close: mockClose,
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

  it('extracts numeric-only landmark coordinates and cleans up on unmount', async () => {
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

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(mockClose).toHaveBeenCalledTimes(1);
    nowSpy.mockRestore();
  });
});
