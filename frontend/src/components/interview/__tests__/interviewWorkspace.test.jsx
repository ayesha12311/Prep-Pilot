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

beforeEach(() => {
  now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    constructor(text) { this.text = text; }
  });
  vi.stubGlobal('speechSynthesis', { speak: vi.fn((value) => { utterance = value; }), cancel: vi.fn() });
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue(QUESTIONS);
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

it('stops the clock while paused and continues from the same time', async () => {
  await open();
  now += 10_000;
  await waitFor(() => expect(clock()).toBe('29:50'));
  fireEvent.click(button('Pause'));
  now += 600_000;
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(clock()).toBe('29:50');
  expect(answerBox().disabled).toBe(true);
  fireEvent.click(button('Resume'));
  now += 10_000;
  await waitFor(() => expect(clock()).toBe('29:40'));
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

it('asks before ending, then shows the summary and records history', async () => {
  const onDashboard = vi.fn();
  await open({ onFinished: onDashboard });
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
  expect(screen.getAllByText('Placeholder: not evaluated yet')).toHaveLength(3);
  expect(readHistory(42)).toMatchObject([{ id: '5', durationSeconds: 90, attempted: 1, total: 3, score: 7 }]);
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

it('restores answers, drafts and time left after a reload', async () => {
  const first = await open();
  fireEvent.change(answerBox(), { target: { value: 'kept draft' } });
  now += 120_000;
  await waitFor(() => expect(clock()).toBe('28:00'));
  first.unmount();
  now += 3_600_000; // away for an hour: leaving does not use up interview time
  await open();
  expect(answerBox().value).toBe('kept draft');
  expect(clock()).toBe('28:00');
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
