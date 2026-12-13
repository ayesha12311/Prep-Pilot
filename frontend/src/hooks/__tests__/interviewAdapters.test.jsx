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
  vi.spyOn(api, 'getAIInterviewTiming').mockResolvedValue({
    interview_id: 7,
    status: 'in_progress',
    time_budget_seconds: 1800,
    elapsed_seconds: 0,
    remaining_time_seconds: 1800,
    is_expired: false,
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

it('submits a typed follow-up with its original question and probe type', async () => {
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 31, question_text: 'Why?' }]);
  const send = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({
      action: 'follow_up', spoken_text: 'What happened next?', probe_type: 'clarify',
    }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ action: 'next' }) });
  vi.stubGlobal('fetch', send);
  render(<InterviewRoom sessionId={42} interviewId={7} />);
  await screen.findByText('Why?');
  for (const text of ['First answer', 'More detail']) {
    act(() => utterance.onend());
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: text } });
    fireEvent.click(screen.getByText('Submit answer'));
    if (text === 'First answer') await screen.findByText('What happened next?', {}, { timeout: 2500 });
  }
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[0][1].body.has('is_follow_up')).toBe(false);
  expect(Object.fromEntries(send.mock.calls[1][1].body)).toEqual({
    question_id: '31', answer_text: 'More detail', is_follow_up: 'true', probe_type: 'clarify',
  });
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

function mockVisualInterview() {
  navigator.mediaDevices.getUserMedia.mockImplementation(async () => ({
    getTracks: () => [{ stop: vi.fn() }],
  }));
  const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const hook = {
    landmarks: face,
    metrics: { faceDetected: true, landmarkCount: 478, eyeContactPct: 91, headStability: 96, timestampMs: 1 },
    isReady: true,
    error: '',
    startDetection: vi.fn().mockResolvedValue(true),
    stopDetection: vi.fn(),
  };
  useLandmarks.mockImplementation(() => ({ ...hook }));
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([
    { id: 10, question_text: 'Question one?' },
    { id: 11, question_text: 'Question two?' },
  ]);
  // Frames seen after the first submit would report a different eye contact value.
  const laterFrame = () => {
    hook.metrics = { ...hook.metrics, eyeContactPct: 12, timestampMs: 2 };
  };
  return { hook, laterFrame };
}

async function answerByTyping(text) {
  fireEvent.change(await screen.findByLabelText(/Or type your answer/i), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /Submit answer/i }));
}

it('resends the original visual snapshot when a failed submission is retried', async () => {
  const { laterFrame } = mockVisualInterview();
  const submit = vi.spyOn(api, 'submitInterviewAnswer')
    .mockRejectedValueOnce(new Error('Server error'))
    .mockRejectedValueOnce(new Error('Server error'))
    .mockResolvedValue({ action: 'next', transcript: 'Answer' });
  render(<InterviewRoom sessionId={42} interviewId={21} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());

  await answerByTyping('Answer');
  await screen.findByText(/Server error/);
  laterFrame();
  await answerByTyping('Answer');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  await screen.findByText(/Server error/);
  await answerByTyping('Answer');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(3));

  for (const [, payload] of submit.mock.calls) {
    expect(payload.landmarks.metrics.eyeContactPct).toBe(91);
  }

  // The next answer must not reuse the previous snapshot.
  await screen.findByText('Question two?', {}, { timeout: 3000 });
  act(() => utterance.onend());
  await answerByTyping('Second answer');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(4));
  expect(submit.mock.calls[3][1].landmarks.metrics.eyeContactPct).toBe(12);
});

it('takes a new snapshot when the candidate records again after a failure', async () => {
  const { laterFrame } = mockVisualInterview();
  vi.spyOn(api, 'transcribeInterviewAudio').mockResolvedValue({ transcript: 'My answer' });
  const submit = vi.spyOn(api, 'submitInterviewAnswer')
    .mockRejectedValueOnce(new Error('Server error'))
    .mockResolvedValue({ action: 'next', transcript: 'My answer' });
  render(<InterviewRoom sessionId={42} interviewId={22} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());

  fireEvent.click(await screen.findByText('Record answer'));
  fireEvent.click(await screen.findByText('Finish answer'));
  await screen.findByText(/Server error/);
  fireEvent.click(screen.getByRole('button', { name: /Discard recording/i }));
  fireEvent.click(await screen.findByText('Record answer'));
  const finish = await screen.findByText('Finish answer');
  laterFrame(); // a frame that arrives during the new recording
  fireEvent.click(finish);
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));

  expect(submit.mock.calls[1][1].landmarks.metrics.eyeContactPct).toBe(12);
});

it('never tracks when the camera was not chosen at setup, even if turned on in the room', async () => {
  const { hook } = mockVisualInterview();
  const submit = vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next' });
  render(<InterviewRoom sessionId={42} interviewId={23} camera={false} />);
  fireEvent.click(await screen.findByRole('button', { name: /Allow camera/i }));
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());
  await answerByTyping('Audio only');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));

  expect(hook.startDetection).not.toHaveBeenCalled();
  expect(submit.mock.calls[0][1].landmarks).toBeUndefined();
  expect(screen.queryByText(/Tracking/)).toBeNull();
});

// Delivers one processed frame per step, then submits and returns the visual payload.
// A number is a detected face with that eye contact; 'none' and 'error' are the other outcomes.
async function visualPayloadFor(frames) {
  const tracking = mockFaceTracking();
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 30, question_text: 'Eyes?' }]);
  const submit = vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next' });
  render(<InterviewRoom sessionId={42} interviewId={30} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());
  const input = await screen.findByLabelText(/Or type your answer/i);
  frames.forEach((frame, i) => {
    if (typeof frame === 'number') {
      tracking.sample(frame);
    } else {
      tracking.landmarks = null;
      tracking.metrics = frame === 'none'
        ? { faceDetected: false, eyeContactPct: 0 }
        : { faceDetected: false, eyeContactPct: null, detectorFailed: true };
    }
    // Each keystroke re-renders the room, which delivers the frame.
    fireEvent.change(input, { target: { value: 'a'.repeat(i + 1) } });
  });
  fireEvent.click(screen.getByRole('button', { name: /Submit answer/i }));
  await waitFor(() => expect(submit).toHaveBeenCalled());
  return submit.mock.calls[0][1].landmarks;
}

it.each([
  ['faces in every frame', [90, 60, 30], 60],
  ['frames without a face counted as zero', [90, 'none', 90, 'none'], 45],
  ['no face on the last frame', [80, 40, 'none'], 40],
])('averages eye contact with %s', async (_, frames, expected) => {
  const payload = await visualPayloadFor(frames);

  expect(payload.metrics.eyeContactPct).toBe(expected);
  expect(payload.metrics.faceDetected).toBe(true);
  expect(payload.landmarks).toHaveLength(478);
});

it('sends zero eye contact and no coordinates when no frame has a face', async () => {
  const payload = await visualPayloadFor(['none', 'none', 'none']);

  expect(payload).toEqual({ metrics: { faceDetected: false, eyeContactPct: 0 } });
});

it.each([
  ['on every frame', ['error', 'error']],
  ['after good frames', [90, 80, 'error']],
  ['before good frames', ['error', 90, 80]],
  ['between frames without a face', ['none', 'error', 'none']],
])('sends null eye contact, never zero, when the detector fails %s', async (_, frames) => {
  const payload = await visualPayloadFor(frames);

  expect(payload.metrics.detectorFailed).toBe(true);
  expect(payload.metrics.eyeContactPct).toBeNull();
});

// Records an answer and leaves transcription pending, so the camera can be toggled meanwhile.
async function submitWithPendingTranscription(interviewId) {
  mockVisualInterview();
  let finishTranscription;
  vi.spyOn(api, 'transcribeInterviewAudio').mockImplementation(
    () => new Promise((resolve) => { finishTranscription = () => resolve({ transcript: 'My answer' }); })
  );
  const submit = vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next' });
  render(<InterviewRoom sessionId={42} interviewId={interviewId} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());
  fireEvent.click(await screen.findByText('Record answer'));
  fireEvent.click(await screen.findByText('Finish answer'));
  await waitFor(() => expect(api.transcribeInterviewAudio).toHaveBeenCalled());
  return { submit, finishTranscription: () => act(async () => finishTranscription()) };
}

async function toggleCameraOffAndOn() {
  fireEvent.click(screen.getByRole('button', { name: /Turn camera off/i }));
  fireEvent.click(screen.getByRole('button', { name: /Allow camera/i }));
  await screen.findByLabelText('Your camera');
}

it('drops the snapshot when the camera goes off and on during transcription', async () => {
  const { submit, finishTranscription } = await submitWithPendingTranscription(31);
  await toggleCameraOffAndOn();
  await finishTranscription();
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][1].landmarks).toBeUndefined();

  // The next answer collects a fresh snapshot.
  await screen.findByText('Question two?', {}, { timeout: 3000 });
  act(() => utterance.onend());
  await answerByTyping('Second answer');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  expect(submit.mock.calls[1][1].landmarks.metrics.eyeContactPct).toBe(91);
});

it('keeps the snapshot when the camera stays on during transcription', async () => {
  const { submit, finishTranscription } = await submitWithPendingTranscription(32);
  await finishTranscription();
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][1].landmarks.metrics.eyeContactPct).toBe(91);
});

it('still sends the snapshot when the interview is ended during transcription', async () => {
  vi.spyOn(api, 'finishAIInterview').mockResolvedValue({ overall_score: 7 });
  const { submit, finishTranscription } = await submitWithPendingTranscription(33);
  fireEvent.click(screen.getByRole('button', { name: 'End Interview' }));
  fireEvent.click(screen.getByRole('button', { name: 'End interview' }));
  await finishTranscription();
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][1].landmarks.metrics.eyeContactPct).toBe(91);
});

it('shows audio-only status when landmark detector failure occurs', async () => {
  const tracking = mockFaceTracking();
  tracking.isReady = false;
  tracking.metrics = { faceDetected: false, detectorFailed: true, eyeContactPct: null };
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 34, question_text: 'Status?' }]);

  render(<InterviewRoom sessionId={42} interviewId={34} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());

  expect(await screen.findByText(/Landmark tracking unavailable • Audio-only mode continues/)).toBeTruthy();
});

it('captures visual data on retry when the initial failed attempt had a null snapshot', async () => {
  const tracking = mockFaceTracking();
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 35, question_text: 'Retry null?' }]);
  const submit = vi.spyOn(api, 'submitInterviewAnswer')
    .mockRejectedValueOnce(new Error('Network error'))
    .mockResolvedValue({ action: 'next', transcript: 'Answer' });

  render(<InterviewRoom sessionId={42} interviewId={35} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());

  // First attempt submits before any landmark sample has arrived.
  await answerByTyping('Answer');
  await screen.findByText(/Network error/);
  expect(submit.mock.calls[0][1].landmarks).toBeUndefined();

  // A landmark sample arrives before the candidate retries.
  tracking.sample(84);
  await answerByTyping('Answer again');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  expect(submit.mock.calls[1][1].landmarks.metrics.eyeContactPct).toBe(84);
});

it('refreshes the visual snapshot on typed-answer fallback after a failed audio submission', async () => {
  const tracking = mockFaceTracking();
  tracking.stopDetection.mockImplementation(() => {
    tracking.landmarks = null;
    tracking.metrics = null;
  });
  tracking.sample(55);
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 36, question_text: 'Fallback?' }]);
  vi.spyOn(api, 'transcribeInterviewAudio').mockRejectedValueOnce(new Error('STT failed'));
  const submit = vi.spyOn(api, 'submitInterviewAnswer').mockResolvedValue({ action: 'next', transcript: 'Typed' });

  render(<InterviewRoom sessionId={42} interviewId={36} camera />);
  await screen.findByLabelText('Your camera');
  act(() => utterance.onend());

  fireEvent.click(await screen.findByText('Record answer'));
  fireEvent.click(await screen.findByText('Finish answer'));
  await screen.findByText(/STT failed/);

  // New frames arrive while the candidate types a fallback answer.
  tracking.sample(88);
  await answerByTyping('Typed fallback');
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][1].landmarks.metrics.eyeContactPct).toBe(88);
});
