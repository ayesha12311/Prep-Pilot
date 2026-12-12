import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useAudioRecorder,
  PREFERRED_AUDIO_MIME_TYPES,
  selectSupportedMimeType,
  isAudioRecordingSupported,
} from '../useAudioRecorder';

function createMockStream() {
  const track = { stop: vi.fn(), kind: 'audio', readyState: 'live' };
  return {
    track,
    stream: {
      getTracks: vi.fn(() => [track]),
    },
  };
}

function createMockMediaRecorderClass({
  supportedTypes = ['audio/webm;codecs=opus', 'audio/webm'],
  finalChunkBytes = ['final-audio-chunk'],
  asyncStop = true,
  throwOnStop = false,
} = {}) {
  const instances = [];

  class MockMediaRecorder {
    static isTypeSupported(type) {
      return supportedTypes.includes(type);
    }

    constructor(stream, options = {}) {
      this.stream = stream;
      this.mimeType = options.mimeType || supportedTypes[0] || 'audio/webm';
      this.state = 'inactive';
      this.ondataavailable = null;
      this.onstop = null;
      this.onerror = null;
      this.start = vi.fn(() => {
        this.state = 'recording';
      });
      this.stop = vi.fn(() => {
        if (throwOnStop) {
          throw new Error('Stop failed');
        }
        if (this.state === 'inactive') return;
        this.state = 'inactive';

        const emitFinalAndStop = () => {
          if (this.ondataavailable && finalChunkBytes.length > 0) {
            this.ondataavailable({
              data: new Blob(finalChunkBytes, { type: this.mimeType }),
            });
          }
          if (this.onstop) {
            this.onstop();
          }
        };

        if (asyncStop) {
          queueMicrotask(emitFinalAndStop);
        } else {
          emitFinalAndStop();
        }
      });
      instances.push(this);
    }
  }

  return { MockMediaRecorder, instances };
}

describe('useAudioRecorder', () => {
  let originalMediaDevices;
  let originalMediaRecorder;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;

  beforeEach(() => {
    originalMediaDevices = navigator.mediaDevices;
    originalMediaRecorder = window.MediaRecorder;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;

    URL.createObjectURL = vi.fn(() => 'blob:mock-audio-url');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
    window.MediaRecorder = originalMediaRecorder;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.useRealTimers();
  });

  it('prioritizes audio/webm;codecs=opus and audio/webm only (no OGG or MP4)', () => {
    expect(PREFERRED_AUDIO_MIME_TYPES).toEqual([
      'audio/webm;codecs=opus',
      'audio/webm',
    ]);

    const { MockMediaRecorder } = createMockMediaRecorderClass({
      supportedTypes: ['audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'],
    });
    window.MediaRecorder = MockMediaRecorder;

    expect(selectSupportedMimeType()).toBe('audio/webm');

    const { MockMediaRecorder: UnsupportedWebmRecorder } = createMockMediaRecorderClass({
      supportedTypes: ['audio/ogg;codecs=opus', 'audio/mp4'],
    });
    window.MediaRecorder = UnsupportedWebmRecorder;
    expect(selectSupportedMimeType()).toBe('');
  });

  it('handles missing window/navigator safely in support check', () => {
    const { MockMediaRecorder } = createMockMediaRecorderClass();
    window.MediaRecorder = MockMediaRecorder;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn() },
    });
    expect(isAudioRecordingSupported()).toBe(true);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });
    expect(isAudioRecordingSupported()).toBe(false);
  });

  it('records audio, captures the final dataavailable chunk before building Blob, and releases tracks', async () => {
    const { stream, track } = createMockStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const { MockMediaRecorder, instances } = createMockMediaRecorderClass({
      finalChunkBytes: ['tail-chunk'],
      asyncStop: true,
    });
    window.MediaRecorder = MockMediaRecorder;

    const onRecordingComplete = vi.fn();
    const { result } = renderHook(() =>
      useAudioRecorder({ onRecordingComplete })
    );

    expect(result.current.status).toBe('idle');
    expect(result.current.isRecording).toBe(false);
    expect(result.current.audioBlob).toBeNull();

    let started;
    await act(async () => {
      started = await result.current.startRecording();
    });

    expect(started).toBe(true);
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(result.current.status).toBe('recording');
    expect(result.current.isRecording).toBe(true);

    // Emit an intermediate chunk before stopping
    act(() => {
      instances[0].ondataavailable({
        data: new Blob(['head-chunk-'], { type: 'audio/webm;codecs=opus' }),
      });
    });

    let stoppedBlob;
    await act(async () => {
      stoppedBlob = await result.current.stopRecording();
    });

    expect(stoppedBlob).toBeInstanceOf(Blob);
    expect(stoppedBlob.type).toBe('audio/webm;codecs=opus');
    expect(stoppedBlob.size).toBe('head-chunk-tail-chunk'.length);
    expect(result.current.status).toBe('stopped');
    expect(result.current.audioBlob).toBe(stoppedBlob);
    expect(result.current.audioUrl).toBe('blob:mock-audio-url');
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(onRecordingComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        blob: stoppedBlob,
        mimeType: 'audio/webm;codecs=opus',
      })
    );
  });

  it('prevents duplicate stop calls and resolves reliably with the same Blob', async () => {
    const { stream } = createMockStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    const { MockMediaRecorder, instances } = createMockMediaRecorderClass({
      asyncStop: true,
    });
    window.MediaRecorder = MockMediaRecorder;

    const { result } = renderHook(() => useAudioRecorder());

    // Calling stopRecording before recording resolves null cleanly
    let idleStop;
    await act(async () => {
      idleStop = await result.current.stopRecording();
    });
    expect(idleStop).toBeNull();

    await act(async () => {
      await result.current.startRecording();
    });

    let p1;
    let p2;
    let results;
    await act(async () => {
      p1 = result.current.stopRecording();
      p2 = result.current.stopRecording();
      results = await Promise.all([p1, p2]);
    });

    expect(instances[0].stop).toHaveBeenCalledTimes(1);
    expect(results[0]).toBeInstanceOf(Blob);
    expect(results[1]).toBe(results[0]);
  });

  it('prevents duplicate start calls while requesting or recording', async () => {
    const { stream } = createMockStream();
    let resolvePermission;
    const getUserMedia = vi.fn(
      () =>
        new Promise((resolve) => {
          resolvePermission = resolve;
        })
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const { MockMediaRecorder } = createMockMediaRecorderClass();
    window.MediaRecorder = MockMediaRecorder;

    const { result } = renderHook(() => useAudioRecorder());

    let p1;
    let p2;
    await act(async () => {
      p1 = result.current.startRecording();
      p2 = result.current.startRecording();
      expect(await p2).toBe(false);
      resolvePermission(stream);
      expect(await p1).toBe(true);
    });

    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('releases microphone tracks immediately if unmounted while getUserMedia is pending', async () => {
    const { stream, track } = createMockStream();
    let resolvePermission;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(
          () =>
            new Promise((resolve) => {
              resolvePermission = resolve;
            })
        ),
      },
    });

    const { MockMediaRecorder, instances } = createMockMediaRecorderClass();
    window.MediaRecorder = MockMediaRecorder;

    const { result, unmount } = renderHook(() => useAudioRecorder());

    let startPromise;
    await act(async () => {
      startPromise = result.current.startRecording();
    });

    unmount();

    await act(async () => {
      resolvePermission(stream);
      const started = await startPromise;
      expect(started).toBe(false);
    });

    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(0);
  });

  it('releases microphone tracks immediately if resetRecording is called while getUserMedia is pending', async () => {
    const { stream, track } = createMockStream();
    let resolvePermission;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(
          () =>
            new Promise((resolve) => {
              resolvePermission = resolve;
            })
        ),
      },
    });

    const { MockMediaRecorder, instances } = createMockMediaRecorderClass();
    window.MediaRecorder = MockMediaRecorder;

    const { result } = renderHook(() => useAudioRecorder());

    let startPromise;
    await act(async () => {
      startPromise = result.current.startRecording();
    });

    act(() => {
      result.current.resetRecording();
    });

    await act(async () => {
      resolvePermission(stream);
      const started = await startPromise;
      expect(started).toBe(false);
    });

    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(0);
    expect(result.current.status).toBe('idle');
  });

  it('cleans up tracks, timers, and object URLs on reset and unmount', async () => {
    const { stream, track } = createMockStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    const { MockMediaRecorder } = createMockMediaRecorderClass();
    window.MediaRecorder = MockMediaRecorder;

    const { result, unmount } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });
    await act(async () => {
      await result.current.stopRecording();
    });

    expect(result.current.audioUrl).toBe('blob:mock-audio-url');

    act(() => {
      result.current.resetRecording();
    });

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-audio-url');
    expect(result.current.audioBlob).toBeNull();
    expect(result.current.audioUrl).toBeNull();
    expect(result.current.status).toBe('idle');

    // Start again and unmount mid-recording
    await act(async () => {
      await result.current.startRecording();
    });

    unmount();
    expect(track.stop).toHaveBeenCalledTimes(2);
  });

  it('resolves stopRecording to null and releases tracks if MediaRecorder.stop throws', async () => {
    const { stream, track } = createMockStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    const { MockMediaRecorder } = createMockMediaRecorderClass({
      throwOnStop: true,
    });
    window.MediaRecorder = MockMediaRecorder;

    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });

    let stoppedBlob;
    await act(async () => {
      stoppedBlob = await result.current.stopRecording();
    });

    expect(stoppedBlob).toBeNull();
    expect(result.current.status).toBe('error');
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('sets UNSUPPORTED_BROWSER error when MediaRecorder is unavailable', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });
    window.MediaRecorder = undefined;

    const { result } = renderHook(() => useAudioRecorder());

    let started;
    await act(async () => {
      started = await result.current.startRecording();
    });

    expect(started).toBe(false);
    expect(result.current.isSupported).toBe(false);
    expect(result.current.status).toBe('error');
    expect(result.current.error?.code).toBe('UNSUPPORTED_BROWSER');
  });
});
