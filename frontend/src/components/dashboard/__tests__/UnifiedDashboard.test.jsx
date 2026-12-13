import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../../../services/api';
import UnifiedDashboard from '../UnifiedDashboard';

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: {} }) }));

const finished = { interview_id: 93, id: 12, status: 'finished', overall_score: 7.4 };
const results = {
  resume_report: { ats_score: 72 },
  aptitude_report: { total_score: 64 },
  interview_report: { interview_id: 35, total_score: 85 },
  completed_modules_count: 3, overall_readiness_score: 70.25,
};

beforeEach(() => {
  vi.spyOn(api, 'getDashboard').mockResolvedValue(results);
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue(finished);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function dashboard(props = {}) {
  return <MemoryRouter><UnifiedDashboard sessionId={42} {...props} /></MemoryRouter>;
}

it('uses the report attempt for the score and link, preserving backend readiness', async () => {
  render(dashboard());
  await screen.findAllByText('7.4 / 10');
  screen.getByText('70.25%');
  expect(api.getDashboard).toHaveBeenCalledWith(42);
  expect(api.getInterviewReport).toHaveBeenCalledWith(42);
  expect(screen.getByText('View Report').getAttribute('href')).toBe('/interview/report/93');
  expect(document.body.textContent).not.toMatch(/simulate|session id|85%|undefined|null%/i);
});

it('shows real zero scores and feedback, omitting missing dimensions', async () => {
  api.getInterviewReport.mockResolvedValue({
    ...finished, overall_score: 0, speech_score: 0, visual_score: null,
    strengths: ['Clear'], weaknesses: ['Too brief'], advice: 'Give examples',
  });
  render(dashboard());
  await screen.findAllByText('0 / 10');
  screen.getByText('Speech: 0 / 10');
  screen.getByText('Clear');
  screen.getByText('Too brief');
  screen.getByText('Give examples');
  expect(screen.queryByText(/Visual:/)).toBeNull();
});

it.each(['pending', 'in_progress', 'processing', 'finished'])('handles %s without a score', async status => {
  api.getInterviewReport.mockResolvedValue({ ...finished, status, overall_score: null });
  render(dashboard());
  await screen.findAllByText(status === 'finished' ? 'Not scored' : 'Pending');
  expect(screen.queryByText(/0 \/ 10|85%/)).toBeNull();
});

it('shows empty states for REPORT_NOT_FOUND and no completed modules', async () => {
  api.getDashboard.mockResolvedValue({ completed_modules_count: 0, overall_readiness_score: 0 });
  api.getInterviewReport.mockRejectedValue({ status: 404, code: 'REPORT_NOT_FOUND' });
  render(dashboard());
  await screen.findAllByText('No interview yet');
  screen.getByText('No scores yet');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(document.body.textContent).not.toMatch(/%|View Report|Retry/);
});

it.each([{ status: 404, code: 'SESSION_NOT_FOUND' }, new Error('Network')])(
  'retries only the failed report request (%s)', async error => {
    api.getInterviewReport.mockRejectedValueOnce(error);
    render(dashboard());
    await screen.findByRole('alert');
    screen.getByText('72%');
    screen.getByText('64%');
    expect(screen.queryByText('No interview yet')).toBeNull();
    fireEvent.click(screen.getByText('Retry'));
    await screen.findAllByText('7.4 / 10');
    expect(api.getDashboard).toHaveBeenCalledTimes(1);
    expect(api.getInterviewReport).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  },
);

it('can recover dashboard results independently', async () => {
  api.getDashboard.mockRejectedValueOnce(new Error('Offline'));
  render(dashboard());
  await screen.findByRole('alert');
  screen.getByText('View Report');
  fireEvent.click(screen.getByText('Retry'));
  await screen.findByText('72%');
  expect(api.getInterviewReport).toHaveBeenCalledTimes(1);
});

it('never links a legacy score to a different attempt', async () => {
  api.getInterviewReport.mockResolvedValue({ ...finished, interview_id: null });
  render(dashboard());
  await screen.findAllByText('7.4 / 10');
  expect(screen.queryByText('View Report')).toBeNull();
});

it('opens real modules', async () => {
  const props = { onOpenInterview: vi.fn(), onOpenAptitudeQuiz: vi.fn(), onOpenAptitudeBank: vi.fn() };
  render(dashboard(props));
  await screen.findByText('Retake Aptitude Quiz');
  for (const label of ['Start Interview', 'Retake Aptitude Quiz', 'Browse Question Bank']) {
    fireEvent.click(screen.getByText(label));
  }
  for (const handler of Object.values(props)) expect(handler).toHaveBeenCalledOnce();
  expect(screen.getByText('Open Resume Studio').getAttribute('href')).toBe('/resume');
});
