import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../../App';
import { api } from '../../../services/api';

vi.mock('../../../context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ sessionId: 42, isAuthenticated: true }),
}));
vi.mock('../InterviewSetup', () => ({
  default: ({ onStarted }) => (
    <button onClick={() => onStarted({ interview_id: 93 }, false)}>Interview setup</button>
  ),
}));

beforeEach(() => {
  vi.spyOn(api, 'getAIInterviewQuestions').mockResolvedValue([{ id: 1, question_text: 'Why this role?' }]);
  vi.spyOn(api, 'getAIInterviewTiming').mockResolvedValue({
    interview_id: 93,
    status: 'in_progress',
    time_budget_seconds: 1800,
    elapsed_seconds: 0,
    remaining_time_seconds: 1800,
    is_expired: false,
  });
  vi.spyOn(api, 'finishAIInterview').mockResolvedValue({ status: 'finished', interview_id: 93 });
  vi.spyOn(api, 'getDashboard').mockResolvedValue({});
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue({
    interview_id: 93, status: 'finished', overall_score: 7,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function checkReport(active, destination) {
  await screen.findByRole('button', { name: 'Download PDF' });
  expect(window.location.pathname + window.location.search + window.location.hash).toBe('/interview/report/93');
  const sidebar = within(screen.getByRole('complementary'));
  expect(sidebar.getByRole('button', { current: 'page' }).textContent).toBe(active);
  expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe(destination);
}

async function endInterview() {
  window.history.replaceState(null, '', '/interview');
  render(<App />);
  fireEvent.click(await screen.findByText('Interview setup'));
  fireEvent.click(await screen.findByText('End Interview'));
  fireEvent.click(screen.getByText('End interview'));
  fireEvent.click(await screen.findByRole('button', { name: 'View Full Report' }));
  await checkReport('Mock Interview', '/interview');
  expect(api.finishAIInterview).toHaveBeenCalledWith(93);
}

it('preserves dashboard navigation across a refresh', async () => {
  window.history.replaceState(null, '', '/dashboard');
  const view = render(<App />);
  fireEvent.click(await screen.findByText('View Report'));
  await checkReport('Dashboard', '/dashboard');
  view.unmount();
  render(<App />);
  await checkReport('Dashboard', '/dashboard');
  fireEvent.click(screen.getByRole('link', { name: 'Back' }));
  await screen.findByText('View Report');
  expect(window.location.pathname).toBe('/dashboard');
});

it('returns to setup after ending an interview and refreshing the report', async () => {
  await endInterview();
  cleanup();
  render(<App />);
  await checkReport('Mock Interview', '/interview');
  fireEvent.click(screen.getByRole('link', { name: 'Back' }));
  await screen.findByText('Interview setup');
  expect(window.location.pathname).toBe('/interview');
});

it('replaces the room history entry so browser Back reaches setup', async () => {
  await endInterview();
  window.history.back();
  await screen.findByText('Interview setup');
  expect(window.location.pathname).toBe('/interview');
  expect(api.getAIInterviewQuestions).toHaveBeenCalledTimes(1);
});

it.each([null, '/interview/room/93', '/interview/room/93?mode=practice#answers', 'https://example.org', '//example.org', '/setup', '/interview/room/94'])(
  'returns to interview setup for a direct or unknown source (%s)', async from => {
    window.history.replaceState(from ? { usr: { from } } : null, '', '/interview/report/93');
    render(<App />);
    await checkReport('Mock Interview', '/interview');
    fireEvent.click(screen.getByRole('link', { name: 'Back' }));
    await screen.findByText('Interview setup');
    expect(window.location.pathname).toBe('/interview');
  },
);
