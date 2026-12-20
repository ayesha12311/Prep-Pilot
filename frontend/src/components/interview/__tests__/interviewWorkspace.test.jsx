import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import InterviewRoom from '../InterviewRoom';
import { readHistory } from '../workspace/history';
import { api } from '../../../services/api';

vi.mock('../../../hooks/useLandmarks', () => {
  const tracking = {
    landmarks: null, metrics: null, isReady: false, error: '',
    startDetection: () => Promise.resolve(false), stopDetection: () => {},
  };
  return { useLandmarks: () => tracking };
});

const QUESTIONS = [
  { id: 1, question_text: 'First question?' },
  { id: 2, question_text: 'Second question?' },
  { id: 3, question_text: 'Third question?' },
];

let utterance;
let now;
let serverStartedAt;

beforeEach(() => {
  now = 1_000_000;
  serverStartedAt = now;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    constructor(text) { this.text = text; }
  });
  vi.stubGlobal('speechSynthesis', { speak: vi.fn((value) => { utterance = value; }), cancel: vi.fn() });
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue(QUESTIONS);
  vi.spyOn(api, 'getAIInterviewTiming').mockImplementation(async (interviewId) => {
    const elapsedSeconds = Math.max(0, (now - serverStartedAt) / 1000);
    const remainingSeconds = Math.max(0, 1800 - elapsedSeconds);
    return {
      interview_id: interviewId,
      status: 'in_progress',
      started_at: new Date(serverStartedAt).toISOString(),
      time_budget_seconds: 1800,
      elapsed_seconds: elapsedSeconds,
      remaining_time_seconds: remainingSeconds,
      is_expired: remainingSeconds <= 0,
    };
  });
  vi.spyOn(api, 'submitInterviewAnswer').mockImplementation(async (_id, { answerText }) => ({ action: 'next', transcript: answerText }));
  vi.spyOn(api, 'finishAIInterview').mockResolvedValue({ overall_score: 7, message: 'Done.' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

const clock = () => screen.getByRole('timer').textContent;
const button = (name) => screen.getByRole('button', { name });
const answerBox = () => screen.getByLabelText(/Or type your answer/i);
const speakDone = () => act(() => utterance.onend());

async function open(props = {}) {
  const room = render(<InterviewRoom sessionId={42} interviewId={5} camera={false} {...props} />);
  await screen.findByText('First question?');
  speakDone();
  await screen.findByLabelText(/Or type your answer/i);
  return room;
}

it('counts down from 30:00 and keeps the time when moving between questions', async () => {
  await open();
  expect(clock()).toBe('30:00');
  now += 65_000;
  await waitFor(() => expect(clock()).toBe('28:55'));
  fireEvent.click(button('Next Question'));
  await screen.findByText('Second question?');
  expect(clock()).toBe('28:55');
  now += 5_000;
  await waitFor(() => expect(clock()).toBe('28:50'));
});

it('keeps the real interview timer running on server wall-clock time while paused, and freezes practice timer', async () => {
  await open();
  now += 10_000;
  await waitFor(() => expect(clock()).toBe('29:50'));
  fireEvent.click(button('Pause'));
  now += 600_000;
  await waitFor(() => expect(clock()).toBe('19:50'));
  expect(answerBox().disabled).toBe(true);
  fireEvent.click(button('Resume'));
  now += 10_000;
  await waitFor(() => expect(clock()).toBe('19:40'));

  cleanup();
  sessionStorage.clear();

  render(<InterviewRoom sessionId={42} interviewId="practice" practice />);
  await screen.findByText('Tell me about yourself and your background.');
  speakDone();
  await screen.findByLabelText(/Or type your answer/i);
  now += 10_000;
  await waitFor(() => expect(clock()).toBe('29:50'));
  fireEvent.click(button('Pause'));
  now += 600_000;
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(clock()).toBe('29:50');
});

it('keeps drafts and submitted answers when moving back and forth', async () => {
  await open();
  fireEvent.change(answerBox(), { target: { value: 'half written' } });
  fireEvent.click(button('Next Question'));
  await screen.findByText('Second question?');
  speakDone();
  await waitFor(() => expect(answerBox().value).toBe(''));
  fireEvent.click(button('Previous Question'));
  await screen.findByText('First question?');
  speakDone();
  await waitFor(() => expect(answerBox().value).toBe('half written'));

  fireEvent.click(button(/Submit answer/i));
  await screen.findByText('Second question?', {}, { timeout: 3000 });
  fireEvent.click(button('Previous Question'));
  expect(await screen.findByText('Answer submitted')).toBeTruthy();
  expect(screen.getByText('half written')).toBeTruthy();
  expect(screen.queryByLabelText(/Or type your answer/i)).toBeNull();
  expect(api.submitInterviewAnswer).toHaveBeenCalledTimes(1);
});

it('returns to a skipped question before finishing', async () => {
  await open();
  fireEvent.click(button('Next Question'));
  fireEvent.click(button('Next Question'));
  await screen.findByText('Third question?');
  speakDone();
  fireEvent.change(await screen.findByLabelText(/Or type your answer/i), { target: { value: 'third' } });
  fireEvent.click(button(/Submit answer/i));
  await screen.findByText('First question?', {}, { timeout: 3000 });
  expect(api.finishAIInterview).not.toHaveBeenCalled();
});

it('asks before ending, then shows the summary without placeholder score cards and records history', async () => {
  const onDashboard = vi.fn();
  const onViewReport = vi.fn();
  await open({ onFinished: onDashboard, onViewReport });
  fireEvent.change(answerBox(), { target: { value: 'my answer' } });
  fireEvent.click(button(/Submit answer/i));
  await screen.findByText('Second question?', {}, { timeout: 3000 });
  now += 90_000;
  await waitFor(() => expect(clock()).toBe('28:30'));

  fireEvent.click(button('End Interview'));
  expect(api.finishAIInterview).not.toHaveBeenCalled();
  fireEvent.click(button('Keep going'));
  expect(screen.queryByRole('alertdialog')).toBeNull();

  fireEvent.click(button('End Interview'));
  fireEvent.click(button('End interview'));
  await screen.findByRole('heading', { name: 'Interview complete' });
  expect(screen.getByText('01:30')).toBeTruthy();
  expect(screen.getByText('1 of 3')).toBeTruthy();
  expect(screen.getByText('Ended early')).toBeTruthy();
  expect(screen.queryByText('Placeholder: not evaluated yet')).toBeNull();
  expect(screen.queryByText('Communication')).toBeNull();
  expect(screen.queryByText('Technical knowledge')).toBeNull();
  expect(screen.queryByText('Confidence')).toBeNull();
  expect(readHistory(42)).toMatchObject([{ id: '5', durationSeconds: 90, attempted: 1, total: 3, score: 7 }]);
  fireEvent.click(button(/View Full Report/));
  expect(onViewReport).toHaveBeenCalledTimes(1);
  fireEvent.click(button(/Return to Dashboard/));
  expect(onDashboard).toHaveBeenCalled();
});

it('sends the typed answer and ends by itself at 00:00', async () => {
  await open();
  fireEvent.change(answerBox(), { target: { value: 'last words' } });
  now += 30 * 60 * 1000;
  await screen.findByRole('heading', { name: 'Interview complete' }, { timeout: 3000 });
  expect(api.submitInterviewAnswer).toHaveBeenCalledWith(5, expect.objectContaining({ answerText: 'last words' }));
  expect(api.finishAIInterview).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Time expired')).toBeTruthy();
  expect(screen.getByText('30:00')).toBeTruthy();
});

it('restores answers and drafts while synchronizing remaining time with backend on reload', async () => {
  const first = await open();
  fireEvent.change(answerBox(), { target: { value: 'kept draft' } });
  now += 120_000;
  await waitFor(() => expect(clock()).toBe('28:00'));
  first.unmount();
  now += 300_000; // 5 minutes elapse while away: server wall-clock continues running
  await open();
  expect(answerBox().value).toBe('kept draft');
  expect(clock()).toBe('23:00');
});

it('finishes gracefully once without submitting answers when reopening an expired interview', async () => {
  serverStartedAt = now - 31 * 60 * 1000;
  const onViewReport = vi.fn();
  render(<InterviewRoom sessionId={42} interviewId={5} camera={false} onViewReport={onViewReport} />);
  await screen.findByRole('heading', { name: 'Interview complete' }, { timeout: 3000 });
  expect(api.finishAIInterview).toHaveBeenCalledTimes(1);
  expect(api.submitInterviewAnswer).not.toHaveBeenCalled();
  expect(screen.getByText('Time expired')).toBeTruthy();
  expect(screen.getByText('30:00')).toBeTruthy();
  fireEvent.click(button(/View Full Report/));
  expect(onViewReport).toHaveBeenCalledTimes(1);
});

it('handles 409 INTERVIEW_FINISHED during answer submit and load gracefully', async () => {
  const finishedErr = Object.assign(new Error('This interview has already finished.'), {
    status: 409,
    code: 'INTERVIEW_FINISHED',
  });
  api.submitInterviewAnswer.mockRejectedValueOnce(finishedErr);
  await open();
  fireEvent.change(answerBox(), { target: { value: 'late answer' } });
  fireEvent.click(button(/Submit answer/i));
  await screen.findByRole('heading', { name: 'Interview complete' }, { timeout: 3000 });
  expect(api.finishAIInterview).toHaveBeenCalledTimes(1);

  cleanup();
  api.getAIInterviewQuestions.mockRejectedValueOnce(finishedErr);
  const onViewReport = vi.fn();
  render(<InterviewRoom sessionId={42} interviewId={5} camera={false} onViewReport={onViewReport} />);
  await screen.findByText('This interview has already finished.');
  fireEvent.click(button(/View Full Report/));
  expect(onViewReport).toHaveBeenCalledTimes(1);
});

it('practises with sample questions without calling the server', async () => {
  render(<InterviewRoom sessionId={42} interviewId="practice" practice />);
  await screen.findByText('Tell me about yourself and your background.');
  speakDone();
  fireEvent.change(await screen.findByLabelText(/Or type your answer/i), { target: { value: 'hello' } });
  fireEvent.click(button(/Submit answer/i));
  await screen.findByText(/Describe a project you are proud of/, {}, { timeout: 3000 });
  expect(api.getAIInterviewQuestions).not.toHaveBeenCalled();
  expect(api.submitInterviewAnswer).not.toHaveBeenCalled();
});

it('sends a recording in progress when time runs out', async () => {
  const track = { stop: vi.fn() };
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [track] }) } });
  vi.stubGlobal('MediaRecorder', class {
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) });
      this.onstop?.();
    }
  });
  vi.spyOn(api, 'transcribeInterviewAudio').mockResolvedValue({ transcript: 'spoken answer' });
  await open();
  fireEvent.click(screen.getByText('Record answer'));
  await screen.findByText('Finish answer');
  now += 30 * 60 * 1000;
  await screen.findByRole('heading', { name: 'Interview complete' }, { timeout: 3000 });
  expect(api.submitInterviewAnswer).toHaveBeenCalledWith(5, expect.objectContaining({ answerText: 'spoken answer' }));
  expect(track.stop).toHaveBeenCalled();
});

it('ignores a stale expired client timer when server timing is unavailable', async () => {
  sessionStorage.setItem('prep_pilot_interview_room_5_timer', JSON.stringify({ deadline: now - 60_000 }));
  api.getAIInterviewTiming.mockRejectedValueOnce(new Error('Timing unavailable'));
  render(<InterviewRoom sessionId={42} interviewId={5} camera={false} />);
  await screen.findByText('First question?');
  expect(api.finishAIInterview).not.toHaveBeenCalled();
  expect(clock()).toBe('30:00');
});

it('shows retry error state on question load failure without calling finish', async () => {
  api.getAIInterviewQuestions.mockRejectedValueOnce(new Error('Server unavailable'));
  render(<InterviewRoom sessionId={42} interviewId={5} camera={false} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Server unavailable');
  expect(button(/Retry/i)).toBeTruthy();
  expect(api.finishAIInterview).not.toHaveBeenCalled();
});

it('offers Start new interview on INTERVIEW_FINISHED load error and finish failure', async () => {
  const finishedErr = Object.assign(new Error('This interview has already finished.'), {
    status: 409,
    code: 'INTERVIEW_FINISHED',
  });
  api.getAIInterviewQuestions.mockRejectedValueOnce(finishedErr);
  const onRetakeLoad = vi.fn();
  render(<InterviewRoom sessionId={42} interviewId={5} camera={false} onViewReport={vi.fn()} onRetake={onRetakeLoad} />);
  await screen.findByText('This interview has already finished.');
  fireEvent.click(button('Start new interview'));
  expect(onRetakeLoad).toHaveBeenCalledTimes(1);

  cleanup();
  serverStartedAt = now - 31 * 60 * 1000;
  api.finishAIInterview.mockRejectedValueOnce(new Error('Database error'));
  const onRetakeFinish = vi.fn();
  render(<InterviewRoom sessionId={42} interviewId={5} camera={false} onRetake={onRetakeFinish} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Database error');
  fireEvent.click(button('Start new interview'));
  expect(onRetakeFinish).toHaveBeenCalledTimes(1);
});
