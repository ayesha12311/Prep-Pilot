import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useAudioRecorder, useSpeechSynthesis } from '../interview';
import { useLandmarks } from '../useLandmarks';
import InterviewRoom from '../../components/interview/InterviewRoom';
import { api } from '../../services/api';

vi.mock('../useLandmarks', () => ({
  useLandmarks: vi.fn(),
}));

let utterance;
let track;

beforeEach(() => {
  useLandmarks.mockReturnValue({
    landmarks: null,
    metrics: null,
    isReady: false,
    error: '',
    startDetection: vi.fn().mockResolvedValue(false),
    stopDetection: vi.fn(),
  });
  track = { stop: vi.fn() };
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) },
  });
  vi.stubGlobal('MediaRecorder', class {
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) });
      this.onstop?.();
    }
  });
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    constructor(text) { this.text = text; }
  });
  vi.stubGlobal('speechSynthesis', {
    speak: vi.fn(value => { utterance = value; }),
    cancel: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it('rejects a failed start and shows readable permission errors', async () => {
  navigator.mediaDevices.getUserMedia.mockRejectedValue({ name: 'NotAllowedError' });
  const { result } = renderHook(useAudioRecorder);
  await act(async () => { await expect(result.current.start()).rejects.toThrow(/microphone/); });
  expect(result.current.error).toMatch(/permission was denied/);
  expect(result.current.isRecording).toBe(false);
});

it('keeps the actual recording after two minutes until sent or discarded', async () => {
  vi.useFakeTimers();
  const { result } = renderHook(useAudioRecorder);
  await act(async () => { await result.current.start(); });
  expect(result.current.isRecording).toBe(true);
  act(() => vi.advanceTimersByTime(120000));
  expect(track.stop).toHaveBeenCalled();
  expect(result.current.isRecording).toBe(false);
  expect(result.current.hasRecording).toBe(true);
  const audio = await result.current.stop();
  expect(audio.size).toBe(5);
  expect(await result.current.stop()).toBe(audio);
  act(() => result.current.discard());
  await expect(result.current.stop()).rejects.toThrow();
});

it('handles silent autoplay blocking and waits for real speech completion on retry', async () => {
  vi.useFakeTimers();
  const { result } = renderHook(useSpeechSynthesis);
  let done;
  act(() => { done = result.current.speak('Question'); });
  act(() => vi.advanceTimersByTime(5000));
  expect(await done).toBe(false);
  act(() => {
    done = result.current.speak('Question');
    utterance.onstart();
    vi.advanceTimersByTime(10000);
  });
  expect(result.current.isSpeaking).toBe(true);
  act(() => utterance.onend());
  expect(await done).toBe(true);
});

it('locks the mic through autoplay retry and sends the real transcript with the recording', async () => {
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 13, question_text: 'Why this role?' }]);
  vi.spyOn(api, 'transcribeInterviewAudio').mockResolvedValue({ transcript: 'My answer' });
  vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next', transcript: 'My answer' });
  render(<InterviewRoom sessionId={42} interviewId={7} />);
  await screen.findByText('Why this role?');
  act(() => utterance.onerror({ error: 'not-allowed' }));
  fireEvent.click(await screen.findByText('Start interview'));
  act(() => utterance.onstart());
  expect(screen.queryByText('Record answer')).toBeNull();
  expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
  act(() => utterance.onend());
  fireEvent.click(await screen.findByText('Record answer'));
  fireEvent.click(await screen.findByText('Finish answer'));
  await waitFor(() => expect(api.submitInterviewAnswer).toHaveBeenCalledWith(7, {
    questionId: 13, answerText: 'My answer', audioBlob: expect.any(Blob),
  }));
  expect(api.transcribeInterviewAudio).toHaveBeenCalledWith(42, 7, expect.any(Blob));
  expect(track.stop).toHaveBeenCalled();
});

it('requests camera separately and releases both tracks on leaving mid-answer', async () => {
  const camera = { stop: vi.fn() };
  navigator.mediaDevices.getUserMedia.mockImplementation(async ({ video }) => ({
    getTracks: () => [video ? camera : track],
  }));
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 5, question_text: 'Hello?' }]);
  const room = render(<InterviewRoom sessionId={42} interviewId={8} camera />);
  await screen.findByLabelText('Your camera');
  expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ video: true, audio: false });
  act(() => utterance.onend());
  fireEvent.click(await screen.findByText('Record answer'));
  await screen.findByText('Finish answer');
  room.unmount();
  expect(camera.stop).toHaveBeenCalled();
  expect(track.stop).toHaveBeenCalled();
});

it('tracks and sends numerical landmarks only while answering with camera on, and stops when camera turns off', async () => {
  const camera = { stop: vi.fn() };
  navigator.mediaDevices.getUserMedia.mockImplementation(async ({ video }) => ({
    getTracks: () => [video ? camera : track],
  }));

  const fakeFace = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  fakeFace[33] = { x: 0.25, y: 0.45, z: 0 };
  fakeFace[263] = { x: 0.75, y: 0.45, z: 0 };

  const startDetection = vi.fn().mockResolvedValue(true);
  const stopDetection = vi.fn();
  const landmarkState = {
    landmarks: fakeFace,
    metrics: {
      faceDetected: true,
      landmarkCount: 478,
      eyeContactPct: 98,
      headStability: 96,
      postureStability: 88,
      gestureFrequency: 4.5,
      timestampMs: 500,
    },
    isReady: true,
    error: '',
    startDetection,
    stopDetection,
  };
  useLandmarks.mockImplementation(() => landmarkState);

  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([
    { id: 10, question_text: 'Question one?' },
    { id: 11, question_text: 'Question two?' },
  ]);
  vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({
    action: 'next',
    ack: 'Got it.',
    transcript: 'Typed answer',
  });

  render(<InterviewRoom sessionId={42} interviewId={9} camera />);
  await screen.findByLabelText('Your camera');

  // While interviewer is still speaking, landmark tracking must NOT start.
  expect(startDetection).not.toHaveBeenCalled();

  // Transition to listening (candidate actively answering).
  act(() => utterance.onend());
  await waitFor(() => expect(startDetection).toHaveBeenCalledTimes(1));

  // Submit answer 1 with camera ON: numerical landmarks/metrics must be attached.
  fireEvent.change(screen.getByLabelText(/Or type your answer/i), {
    target: { value: 'Typed answer' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Submit answer/i }));

  await waitFor(() => expect(api.submitInterviewAnswer).toHaveBeenCalledTimes(1));
  const [, firstPayload] = api.submitInterviewAnswer.mock.calls[0];
  expect(firstPayload.landmarks).toEqual({
    landmarks: expect.any(Array),
    metrics: expect.objectContaining({
      faceDetected: true,
      landmarkCount: 478,
      eyeContactPct: 98,
      headStability: 96,
      postureStability: 88,
      gestureFrequency: 4.5,
    }),
  });
  expect(firstPayload.landmarks.landmarks).toHaveLength(478);
  expect(stopDetection).toHaveBeenCalled();

  // Wait for Question 2 speaking -> listening, then turn camera OFF mid-answer.
  await waitFor(() => expect(screen.getByText('Question two?')).toBeTruthy(), { timeout: 3000 });
  act(() => utterance.onend());
  const answerInput2 = await screen.findByLabelText(/Or type your answer/i);
  fireEvent.click(screen.getByRole('button', { name: /Turn camera off/i }));
  expect(camera.stop).toHaveBeenCalledTimes(1);

  fireEvent.change(answerInput2, {
    target: { value: 'Audio only answer' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Submit answer/i }));

  await waitFor(() => expect(api.submitInterviewAnswer).toHaveBeenCalledTimes(2));
  const [, secondPayload] = api.submitInterviewAnswer.mock.calls[1];
  expect(secondPayload.landmarks).toBeUndefined();
});

function mockFaceTracking() {
  const fakeFace = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const state = {
    landmarks: null, metrics: null, isReady: true, error: '',
    startDetection: vi.fn().mockResolvedValue(true), stopDetection: vi.fn(),
  };
  useLandmarks.mockImplementation(() => ({ ...state }));
  state.sample = (eyeContactPct) => {
    state.landmarks = [...fakeFace];
    state.metrics = { faceDetected: true, landmarkCount: 478, eyeContactPct };
  };
  return state;
}

it('sends eye contact averaged over the answer, not the last frame', async () => {
  const tracking = mockFaceTracking();
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 20, question_text: 'Average?' }]);
  vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next', transcript: 'ok' });
  render(<InterviewRoom sessionId={42} interviewId={20} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());
  const input = await screen.findByLabelText(/Or type your answer/i);
  // Each keystroke re-renders the room, which delivers the next tracking sample.
  tracking.sample(100);
  fireEvent.change(input, { target: { value: 'o' } });
  tracking.sample(20);
  fireEvent.change(input, { target: { value: 'ok' } });
  fireEvent.click(screen.getByRole('button', { name: /Submit answer/i }));
  await waitFor(() => expect(api.submitInterviewAnswer).toHaveBeenCalled());
  expect(api.submitInterviewAnswer.mock.calls[0][1].landmarks.metrics.eyeContactPct).toBe(60);
});

it('never tracks a camera that was not opted in at setup', async () => {
  const tracking = mockFaceTracking();
  tracking.sample(90);
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 21, question_text: 'Opted out?' }]);
  vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next', transcript: 'ok' });
  render(<InterviewRoom sessionId={42} interviewId={21} camera={false} />);
  await screen.findByText('Opted out?');
  fireEvent.click(screen.getByRole('button', { name: /Allow camera/i }));
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());
  fireEvent.change(await screen.findByLabelText(/Or type your answer/i), { target: { value: 'ok' } });
  fireEvent.click(screen.getByRole('button', { name: /Submit answer/i }));
  await waitFor(() => expect(api.submitInterviewAnswer).toHaveBeenCalled());
  expect(tracking.startDetection).not.toHaveBeenCalled();
  expect(api.submitInterviewAnswer.mock.calls[0][1].landmarks).toBeUndefined();
});
