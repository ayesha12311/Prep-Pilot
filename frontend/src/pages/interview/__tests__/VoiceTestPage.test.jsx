import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import VoiceTestPage from '../VoiceTestPage';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ sessionId: 42, loading: false }),
}));

vi.mock('../../../hooks/useAudioRecorder', () => ({
  useAudioRecorder: () => ({
    status: 'idle',
    isRecording: false,
    durationMs: 0,
    audioBlob: null,
    audioUrl: null,
    audioLevel: 0,
    error: null,
    start: vi.fn(),
    stop: vi.fn(),
    reset: vi.fn(),
  }),
}));

vi.mock('../../../hooks/useSpeech', () => ({
  useSpeech: () => ({
    isSupported: true,
    isSpeaking: false,
    isMuted: false,
    lastText: '',
    error: '',
    speak: vi.fn(),
    replay: vi.fn(),
    stop: vi.fn(),
    toggleMute: vi.fn(),
  }),
}));

vi.mock('../../../hooks/useLandmarks', () => ({
  useLandmarks: () => ({
    landmarks: null,
    metrics: {
      faceDetected: false,
      detectorFailed: true,
      landmarkCount: 0,
      eyeContactPct: null,
      headStability: null,
      postureStability: null,
      gestureFrequency: null,
    },
    isReady: false,
    error: 'Detector unavailable',
    startDetection: vi.fn().mockResolvedValue(false),
    stopDetection: vi.fn(),
  }),
}));

vi.mock('../../../components/interview/PermissionsPanel', () => ({
  default: ({ onCameraStream }) => (
    <button type="button" onClick={() => onCameraStream({ getTracks: () => [] })}>
      Enable test camera
    </button>
  ),
}));

describe('VoiceTestPage', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders N/A instead of broken percentage signs when detector metrics are missing', () => {
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue();

    render(<VoiceTestPage />);
    fireEvent.click(screen.getByRole('button', { name: /Enable test camera/i }));

    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.getAllByText('N/A').length).toBe(4);
  });
});
