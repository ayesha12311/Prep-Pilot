import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import InterviewRoom from '../InterviewRoom';
import { api } from '../../../services/api';

vi.mock('../../../hooks/useLandmarks', () => {
  const tracking = {
    landmarks: null, metrics: null, isReady: false, error: '',
    startDetection: () => Promise.resolve(false), stopDetection: () => {},
  };
  return { useLandmarks: () => tracking };
});

let utterance;
let recognitions;
let tracks;
const live = () => recognitions.filter((r) => r.running);

class FakeRecognition {
  constructor() { recognitions.push(this); this.running = false; }
  start() { this.running = true; this.onstart?.(); }
  abort() { this.running = false; }
  // test helpers
  say(text, isFinal = true) {
    const result = Object.assign([{ transcript: text }], { isFinal });
    this.onresult?.({ resultIndex: 0, results: [result] });
  }
  end(error) {
    if (error) this.onerror?.({ error });
    this.running = false;
    this.onend?.();
  }
}

beforeEach(() => {
  recognitions = [];
  tracks = [];
  localStorage.clear();
  vi.stubGlobal('SpeechRecognition', FakeRecognition);
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text; } });
  vi.stubGlobal('speechSynthesis', { speak: vi.fn((value) => { utterance = value; }), cancel: vi.fn() });
  vi.stubGlobal('navigator', {
    userAgent: 'test',
    mediaDevices: {
      getUserMedia: vi.fn(async () => {
        const track = { stop: vi.fn() };
        tracks.push(track);
        return { getTracks: () => [track] };
      }),
    },
  });
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([
    { id: 1, question_text: 'First question?' },
    { id: 2, question_text: 'Second question?' },
  ]);
  vi.spyOn(api, 'submitInterviewAnswer').mockImplementation(async (_id, { answerText }) => ({ action: 'next', transcript: answerText }));
  vi.spyOn(api, 'finishAIInterview').mockResolvedValue({ overall_score: null });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

const box = () => screen.getByLabelText(/Or type your answer/i);
const micState = () => screen.getByTestId('mic-state').textContent;
const button = (name) => screen.getByRole('button', { name });
const speakDone = () => act(async () => { utterance.onend(); });

async function open() {
  const room = render(<InterviewRoom sessionId={42} interviewId={5} camera={false} />);
  await screen.findByText('First question?');
  return room;
}

async function listen() {
  fireEvent.click(button('Turn microphone on'));
  await waitFor(() => expect(live()).toHaveLength(1));
  return live()[0];
}

it('does not listen until the mic is on and it is the candidate’s turn', async () => {
  await open();
  fireEvent.click(button('Turn microphone on'));
  expect(recognitions).toHaveLength(0); // the interviewer is still speaking
  await speakDone();
  await waitFor(() => expect(live()).toHaveLength(1));
  expect(live()[0]).toMatchObject({ lang: 'en-IN', continuous: true, interimResults: true });
  expect(micState()).toBe('Listening…');
});

it('writes spoken sentences into the answer and sends them to the backend', async () => {
  await open();
  await speakDone();
  const mic = await listen();
  act(() => mic.say('I built a web app', false));
  expect(screen.getByTestId('interim').textContent).toContain('I built a web app');
  act(() => mic.say('I built a web app.'));
  act(() => mic.say('I also wrote tests.'));
  expect(box().value).toBe('I built a web app. I also wrote tests.');
  expect(micState()).toBe('Speech recognized');

  act(() => mic.say('And deployed it', false)); // still unfinished at submit time
  fireEvent.click(button(/Submit answer/i));
  await waitFor(() => expect(api.submitInterviewAnswer).toHaveBeenCalledWith(5, expect.objectContaining({
    questionId: 1, answerText: 'I built a web app. I also wrote tests. And deployed it',
  })));
  expect(mic.running).toBe(false);
  expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true);

  // Next question: nothing carried over, and listening resumes on its own.
  await screen.findByText('Second question?', {}, { timeout: 3000 });
  await speakDone();
  await waitFor(() => expect(live()).toHaveLength(1));
  expect(box().value).toBe('');
});

it('restarts after the browser stops listening, with only one recognizer at a time', async () => {
  await open();
  await speakDone();
  const first = await listen();
  act(() => first.end('no-speech'));
  await waitFor(() => expect(live()).toHaveLength(1), { timeout: 3000 });
  expect(live()[0]).not.toBe(first);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('stops when the mic is turned off and works again when turned back on', async () => {
  await open();
  await speakDone();
  const mic = await listen();
  fireEvent.click(button('Turn microphone off'));
  expect(mic.running).toBe(false);
  expect(tracks[0].stop).toHaveBeenCalled();
  expect(micState()).toBe('Microphone off');
  const again = await listen();
  act(() => again.say('back again'));
  expect(box().value).toBe('back again');
});

it('remembers that the mic was on after a reload', async () => {
  const first = await open();
  await speakDone();
  await listen();
  first.unmount();
  expect(live()).toHaveLength(0);
  await open();
  await speakDone();
  await waitFor(() => expect(live()).toHaveLength(1));
});

it('keeps each question’s spoken words separate when navigating', async () => {
  await open();
  await speakDone();
  const mic = await listen();
  act(() => mic.say('answer one', false));
  fireEvent.click(button('Next Question'));
  await screen.findByText('Second question?');
  expect(mic.running).toBe(false);
  await speakDone();
  expect(box().value).toBe('');
  fireEvent.click(button('Previous Question'));
  await screen.findByText('First question?');
  await speakDone();
  await waitFor(() => expect(box().value).toBe('answer one'));
});

it.each([
  ['NotAllowedError', /permission is blocked/i, 'Mic blocked'],
  ['NotFoundError', /No microphone was found/i, 'Recognition error'],
  ['NotReadableError', /used by another app/i, 'Recognition error'],
])('explains a %s from the microphone and can try again', async (name, message, label) => {
  navigator.mediaDevices.getUserMedia.mockRejectedValueOnce({ name });
  await open();
  await speakDone();
  fireEvent.click(button('Turn microphone on'));
  expect((await screen.findByRole('alert')).textContent).toMatch(message);
  expect(micState()).toBe(label);
  expect(recognitions).toHaveLength(0);
  fireEvent.click(button('Try again'));
  await waitFor(() => expect(live()).toHaveLength(1));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('gives up with a message when the speech service stays unreachable', async () => {
  await open();
  await speakDone();
  await listen();
  for (let i = 0; i < 3; i += 1) {
    await waitFor(() => expect(live()).toHaveLength(1), { timeout: 4000 });
    act(() => live()[0].end('network'));
  }
  expect(screen.getByRole('alert').textContent).toMatch(/cannot be reached/);
  expect(micState()).toBe('Recognition error');
}, 15000);

it('says when the browser has no speech recognition', async () => {
  vi.stubGlobal('SpeechRecognition', undefined);
  await open();
  await speakDone();
  fireEvent.click(button('Turn microphone on'));
  expect(screen.getByText(/not available in this browser/)).toBeTruthy();
  expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
});
