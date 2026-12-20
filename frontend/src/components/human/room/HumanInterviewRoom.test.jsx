import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getRoomJoinInfo, startRoom, endRoom } from '../../../services/human/roomApi';
import HumanInterviewRoom from './HumanInterviewRoom';

vi.mock('../../../services/human/roomApi', () => ({
  getRoomJoinInfo: vi.fn(), startRoom: vi.fn(), endRoom: vi.fn(),
}));

const open = {
  human_interview_id: 42, join_state: 'open', role: 'candidate', display_name: 'Sam',
  server_time: '2030-01-01T12:00:00', scheduled_start: '2030-01-01T12:10:02',
  join_opens_at: '2030-01-01T12:00:02', room_name: 'example', jitsi_domain: 'video.example',
};
let events;
let dispose;
let script;

beforeEach(() => {
  vi.useFakeTimers();
  events = {};
  dispose = vi.fn();
  script = document.createElement('script');
  script.src = 'https://video.example/external_api.js';
  document.head.appendChild(script);
  window.JitsiMeetExternalAPI = vi.fn(function () {
    this.on = (name, handler) => { events[name] = handler; };
    this.dispose = dispose;
  });
  getRoomJoinInfo.mockResolvedValue(open);
  startRoom.mockResolvedValue({});
  endRoom.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  script.remove();
  delete window.JitsiMeetExternalAPI;
  vi.useRealTimers();
});

async function mount(id = '42', Wrapper = React.Fragment) {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={['/room/' + id]}>
        <Routes><Route path="/room/:humanInterviewId" element={<Wrapper><HumanInterviewRoom /></Wrapper>} /></Routes>
      </MemoryRouter>
    );
  });
}

it.each(['abc', '<1>', 404, 422])('shows interview not found for %s', async value => {
  if (typeof value === 'string') {
    const realApi = await vi.importActual('../../../services/human/roomApi');
    getRoomJoinInfo.mockImplementationOnce(realApi.getRoomJoinInfo);
    await mount(value);
  } else {
    getRoomJoinInfo.mockRejectedValueOnce({ status: value });
    await mount();
  }
  expect(screen.getByRole('heading').textContent).toMatch(/couldn’t find this interview/i);
  expect(screen.queryByText('Retry')).toBeNull();
});

it('clears pending script and polling timers on unmount', async () => {
  delete window.JitsiMeetExternalAPI;
  await mount();
  expect(vi.getTimerCount()).toBeGreaterThan(0);
  cleanup();
  expect(vi.getTimerCount()).toBe(0);
});

it('waits for the server opening, starts once and handles a remote end', async () => {
  getRoomJoinInfo.mockResolvedValueOnce({ ...open, join_state: 'not_open', room_name: null, jitsi_domain: null });
  await mount();
  expect(screen.getByRole('timer').textContent).toBe('00:00:02');
  expect(window.JitsiMeetExternalAPI).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(window.JitsiMeetExternalAPI).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('End interview')).toBeNull();
  expect(startRoom).not.toHaveBeenCalled();
  act(() => {
    events.videoConferenceJoined();
    events.videoConferenceJoined();
  });
  expect(startRoom).toHaveBeenCalledTimes(1);
  getRoomJoinInfo.mockRejectedValueOnce({ status: 409, code: 'JOIN_WINDOW_CLOSED' });
  await act(() => vi.advanceTimersByTimeAsync(15000));
  expect(dispose).not.toHaveBeenCalled();
  getRoomJoinInfo.mockRejectedValueOnce({ status: 409, code: 'INTERVIEW_ENDED' });
  await act(() => vi.advanceTimersByTimeAsync(15000));
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(screen.getByText('View interview report').getAttribute('href')).toBe('/interview/human/report/42');
  const count = getRoomJoinInfo.mock.calls.length;
  await act(() => vi.advanceTimersByTimeAsync(30000));
  expect(getRoomJoinInfo).toHaveBeenCalledTimes(count);
});

it('keeps video on a failed start and recreates it on manual rejoin', async () => {
  startRoom.mockRejectedValueOnce(new Error());
  await mount('42', React.StrictMode);
  await act(async () => events.videoConferenceJoined());
  expect(screen.getByText(/save the start time/)).toBeTruthy();
  act(() => events.micError());
  fireEvent.click(screen.getByText('Stay in call'));
  expect(dispose).not.toHaveBeenCalled();
  act(() => window.dispatchEvent(new Event('offline')));
  await act(async () => { fireEvent.click(screen.getByText('Rejoin')); });
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(window.JitsiMeetExternalAPI).toHaveBeenCalledTimes(2);
  act(() => events.videoConferenceJoined());
  expect(startRoom).toHaveBeenCalledTimes(1);
});

it('requires confirmation before ending and links the interviewer to feedback', async () => {
  getRoomJoinInfo.mockResolvedValueOnce({ ...open, role: 'interviewer' });
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  await mount();
  fireEvent.click(screen.getByText('End interview'));
  expect(endRoom).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByText('End interview')); });
  expect(endRoom).toHaveBeenCalledWith(42);
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Give feedback').getAttribute('href')).toBe('/interview/human/feedback/42');
});
