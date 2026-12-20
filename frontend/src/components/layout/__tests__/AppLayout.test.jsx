import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import AppLayout from '../AppLayout';
import UnifiedDashboard from '../../dashboard/UnifiedDashboard';
import ResumeStudioPage from '../../resume/ResumeStudioPage';

vi.mock('../../../context/AuthContext', () => ({ useAuth: vi.fn() }));

const scores = value => ({ completed_modules_count: 1, overall_readiness_score: value });
const empty = { completed_modules_count: 0, overall_readiness_score: 0 };
const sidebar = () => within(screen.getByRole('complementary'));

beforeEach(() => {
  useAuth.mockReturnValue({ sessionId: 42 });
  vi.spyOn(api, 'getDashboard').mockResolvedValue(empty);
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function app(path = '/dashboard', quizPage = <Link to="/aptitude/report">Finish quiz</Link>) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<UnifiedDashboard sessionId={42} />} />
          <Route path="/resume" element={<ResumeStudioPage sessionId={42} />} />
          <Route path="/aptitude/quiz" element={quizPage} />
          <Route path="/setup" element={<p>Setup page</p>} />
          <Route path="/interview/human/booking" element={<p>Live Interview page</p>} />
          <Route path="/interview/human/slots" element={<p>Slots page</p>} />
          <Route path="/aptitude/report" element={<p>Report</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

const button = name => screen.getByRole('button', { name });

it('switches between dropdowns and toggles the active one off', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  const bell = button('Notifications');
  const copilot = button('AI Copilot');
  fireEvent.click(bell);
  screen.getByRole('heading', { name: 'Notifications' });
  expect(bell.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(copilot);
  expect(bell.getAttribute('aria-expanded')).toBe('false');
  expect(copilot.getAttribute('aria-expanded')).toBe('true');
  expect(screen.queryByText('No notifications yet')).toBeNull();
  screen.getByText('Not available yet');
  fireEvent.click(copilot);
  expect(copilot.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('Not available yet')).toBeNull();
});

it.each(['Notifications', 'AI Copilot'])('dismisses %s on outside click, Escape and X', async name => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  const trigger = button(name);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('heading', { name }));
  screen.getByRole('region', { name });
  fireEvent.click(screen.getByRole('main'));
  expect(screen.queryByRole('region', { name })).toBeNull();
  fireEvent.click(trigger);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('region', { name })).toBeNull();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.click(button('Close ' + name));
  expect(screen.queryByRole('region', { name })).toBeNull();
});

it('closes on route change without an outside click', async () => {
  let navigate;
  function Quiz() {
    navigate = useNavigate();
    return null;
  }
  render(app('/aptitude/quiz', <Quiz />));
  await sidebar().findByText('No scores yet');
  fireEvent.click(button('Notifications'));
  screen.getByText('No notifications yet');
  act(() => navigate('/aptitude/report'));
  await screen.findByText('Report');
  expect(screen.queryByText('No notifications yet')).toBeNull();
});

it('navigates from a Copilot shortcut and closes the dropdown', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  fireEvent.click(button('AI Copilot'));
  fireEvent.click(button('Edit Profile & JD'));
  await screen.findByText('Setup page');
  expect(screen.queryByText('Not available yet')).toBeNull();
});

it('uses the signed-in name and clears it when the next account has no name', async () => {
  useAuth.mockReturnValue({ sessionId: 42, user: { full_name: ' Priya Rao ' } });
  const view = render(app('/aptitude/quiz'));
  screen.getByText('Priya Rao');
  useAuth.mockReturnValue({ sessionId: 43, user: { full_name: '   ' } });
  view.rerender(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  screen.getByText('User');
  expect(document.body.textContent).not.toMatch(/Priya Rao|Alex Morgan/);
});

it('opens empty notifications without an unread badge or sample alerts', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  const bell = screen.getByRole('button', { name: 'Notifications' });
  expect(bell.querySelector('span')).toBeNull();
  fireEvent.click(bell);
  screen.getByText('No notifications yet');
  expect(document.body.textContent).not.toMatch(/Resume ATS Scanned|88%|AI Suggestion Ready|Verbal reasoning/);
  fireEvent.click(bell);
  expect(screen.queryByText('No notifications yet')).toBeNull();
});

it('keeps Copilot shortcuts without claiming live services or personalized advice', async () => {
  render(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  fireEvent.click(screen.getByRole('button', { name: 'AI Copilot' }));
  screen.getByText('Not available yet');
  screen.getByRole('button', { name: 'Open Resume Analysis' });
  screen.getByRole('button', { name: 'Edit Profile & JD' });
  expect(document.body.textContent).not.toMatch(/AI Active|Assistant Online|Software Engineer|system design|Systems Operational/i);
});

it('shares one backend response with the dashboard and preserves decimals', async () => {
  api.getDashboard.mockResolvedValue(scores(63.27));
  render(app());
  await sidebar().findByText('63.27%');
  within(screen.getByRole('main')).getByText('63.27%');
  expect(sidebar().getByRole('progressbar').firstChild.style.width).toBe('63.27%');
  expect(api.getDashboard).toHaveBeenCalledTimes(1);
});

it('shows neither percentage nor benchmark for an empty account', async () => {
  render(app());
  await sidebar().findByText('No scores yet');
  expect(sidebar().queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('complementary').textContent).not.toMatch(/%|benchmark/);
});

it('refreshes on result navigation and preserves a real zero', async () => {
  api.getDashboard.mockResolvedValueOnce(empty).mockResolvedValue(scores(0));
  render(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  fireEvent.click(screen.getByText('Finish quiz'));
  await sidebar().findByText('0%');
});

it('clears the previous value during refresh and on failure', async () => {
  api.getDashboard.mockResolvedValueOnce(scores(61)).mockRejectedValueOnce(new Error('offline'));
  render(app('/aptitude/quiz'));
  await sidebar().findByText('61%');
  fireEvent.click(screen.getByText('Finish quiz'));
  expect(sidebar().queryByRole('progressbar')).toBeNull();
  await sidebar().findByText('Unavailable');
  expect(sidebar().queryByText(/%/)).toBeNull();
});

it('resets for a different login and ignores late responses from older sessions', async () => {
  let resolveOld;
  api.getDashboard.mockResolvedValueOnce(scores(70))
    .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  const view = render(app('/aptitude/quiz'));
  await sidebar().findByText('70%');
  useAuth.mockReturnValue({ sessionId: 43 });
  view.rerender(app('/aptitude/quiz'));
  expect(sidebar().queryByText(/%/)).toBeNull();
  useAuth.mockReturnValue({ sessionId: 44 });
  view.rerender(app('/aptitude/quiz'));
  await sidebar().findByText('No scores yet');
  expect(api.getDashboard).toHaveBeenLastCalledWith(44);
  await act(async () => resolveOld(scores(91)));
  expect(sidebar().queryByText(/%/)).toBeNull();
});

it('refreshes after a successful resume analysis without navigation', async () => {
  vi.spyOn(api, 'getResumeStatus').mockResolvedValue({ has_resume: true });
  vi.spyOn(api, 'getResumeReport').mockRejectedValue(new Error('No report'));
  vi.spyOn(api, 'analyzeResume').mockResolvedValue({ ats_score: 81 });
  api.getDashboard.mockResolvedValueOnce(empty).mockResolvedValue(scores(68));
  render(app('/resume'));
  await sidebar().findByText('No scores yet');
  fireEvent.click(await screen.findByText('Run Full ATS Analysis'));
  await sidebar().findByText('68%');
  expect(api.getDashboard).toHaveBeenCalledTimes(2);
});

it('shows Live Interview instead of Target Role & JD in sidebar and preserves Profile Setup', async () => {
  render(app('/dashboard'));
  await sidebar().findByText('No scores yet');

  expect(sidebar().queryByRole('button', { name: /Target Role & JD/i })).toBeNull();
  const liveBtn = sidebar().getByRole('button', { name: 'Live Interview' });
  const mockBtn = sidebar().getByRole('button', { name: 'Mock Interview' });
  const setupBtn = sidebar().getByRole('button', { name: /Profile Setup/i });

  fireEvent.click(liveBtn);
  await screen.findByText('Live Interview page');
  expect(liveBtn.getAttribute('aria-current')).toBe('page');
  expect(mockBtn.getAttribute('aria-current')).toBeNull();

  fireEvent.click(setupBtn);
  await screen.findByText('Setup page');
});

it('links to the Interviewer Slots page and marks it active', async () => {
  render(app('/setup'));
  await sidebar().findByText('Interviewer Slots');
  fireEvent.click(button('Interviewer Slots'));
  await screen.findByText('Slots page');
  expect(button('Interviewer Slots').getAttribute('aria-current')).toBe('page');
});

it('marks only Interviewer Slots active on the slots page, and only Live Interview on the booking page', async () => {
  render(app('/interview/human/slots'));
  await sidebar().findByText('Interviewer Slots');
  expect(sidebar().getByRole('button', { name: 'Interviewer Slots' }).getAttribute('aria-current')).toBe('page');
  expect(sidebar().getByRole('button', { name: 'Live Interview' }).getAttribute('aria-current')).toBeNull();

  fireEvent.click(sidebar().getByRole('button', { name: 'Live Interview' }));
  await screen.findByText('Live Interview page');
  expect(sidebar().getByRole('button', { name: 'Live Interview' }).getAttribute('aria-current')).toBe('page');
  expect(sidebar().getByRole('button', { name: 'Interviewer Slots' }).getAttribute('aria-current')).toBeNull();
});

it('keeps the Live Interview items as plainly named buttons with decorative icons', async () => {
  render(app('/dashboard'));
  await sidebar().findByText('No scores yet');
  ['Live Interview', 'Interviewer Slots'].forEach((name) => {
    const item = sidebar().getByRole('button', { name });
    expect(item.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
  });
});

it('shows a polished empty notifications panel with a labelled close button and no badge', async () => {
  render(app('/dashboard'));
  await sidebar().findByText('No scores yet');
  const bell = screen.getByRole('button', { name: 'Notifications' });
  expect(bell.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(bell);

  const panel = screen.getByRole('region', { name: 'Notifications' });
  expect(bell.getAttribute('aria-expanded')).toBe('true');
  expect(within(panel).getByRole('heading', { name: 'Notifications' })).toBeTruthy();
  expect(within(panel).getByText('No notifications yet')).toBeTruthy();
  expect(within(panel).getByText("You're all caught up.")).toBeTruthy();
  expect(within(panel).queryByRole('listitem')).toBeNull();

  fireEvent.click(within(panel).getByRole('button', { name: 'Close Notifications' }));
  expect(screen.queryByRole('region', { name: 'Notifications' })).toBeNull();
  expect(document.activeElement).toBe(bell);
});

it('closes the notifications panel with Escape and returns focus to the bell', async () => {
  render(app('/dashboard'));
  await sidebar().findByText('No scores yet');
  const bell = screen.getByRole('button', { name: 'Notifications' });
  fireEvent.click(bell);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('region', { name: 'Notifications' })).toBeNull();
  expect(document.activeElement).toBe(bell);
});

it('leaves the AI Copilot panel with its original layout', async () => {
  render(app('/dashboard'));
  await sidebar().findByText('No scores yet');
  fireEvent.click(screen.getByRole('button', { name: 'AI Copilot' }));
  const panel = screen.getByRole('region', { name: 'AI Copilot' });
  expect(within(panel).getByText('Not available yet')).toBeTruthy();
  expect(within(panel).getByRole('button', { name: 'Close AI Copilot' })).toBeTruthy();
  expect(panel.className).toMatch(/space-y-3/);
});
