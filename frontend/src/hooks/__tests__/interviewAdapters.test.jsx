import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useAudioRecorder, useSpeechSynthesis } from '../interview';
import InterviewRoom from '../../components/interview/InterviewRoom';
import { api } from '../../services/api';

let utterance;
let track;

beforeEach(() => {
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
