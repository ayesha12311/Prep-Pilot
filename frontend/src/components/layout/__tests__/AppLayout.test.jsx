import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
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

function app(path = '/dashboard') {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<UnifiedDashboard sessionId={42} />} />
          <Route path="/resume" element={<ResumeStudioPage sessionId={42} />} />
          <Route path="/aptitude/quiz" element={<Link to="/aptitude/report">Finish quiz</Link>} />
          <Route path="/aptitude/report" element={<p>Report</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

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
