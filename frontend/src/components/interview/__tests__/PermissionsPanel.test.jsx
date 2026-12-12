import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import PermissionsPanel from '../PermissionsPanel';

describe('PermissionsPanel', () => {
  let originalMediaDevices;

  beforeEach(() => {
    originalMediaDevices = navigator.mediaDevices;
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: originalMediaDevices,
    });
  });

  it('requests camera separately with audio: false and falls back cleanly on denial', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(
      Object.assign(new Error('Denied'), { name: 'NotAllowedError' })
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    render(<PermissionsPanel />);
    expect(screen.getByText(/Audio-only mode/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Allow camera/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('continue with audio only');
    });
    expect(getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
  });

  it('enables and disables camera stream cleanly', async () => {
    const track = { stop: vi.fn() };
    const stream = { getTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });

    const onCameraStream = vi.fn();
    const onCameraDisabled = vi.fn();

    render(
      <PermissionsPanel
        onCameraStream={onCameraStream}
        onCameraDisabled={onCameraDisabled}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Allow camera/i }));

    await waitFor(() => {
      expect(onCameraStream).toHaveBeenCalledWith(stream);
    });

    fireEvent.click(screen.getByRole('button', { name: /Turn camera off/i }));
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(onCameraDisabled).toHaveBeenCalledTimes(1);
  });
});
