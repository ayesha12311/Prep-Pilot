import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import * as reportApi from '../../../../services/human/reportApi';
import HumanReportPage from '../HumanReportPage';
import HumanInterviewCard from '../HumanInterviewCard';

vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({ sessionId: 77, user: { full_name: 'Jane Doe' } }),
}));

vi.mock('../../../../context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false }),
}));

const completedReport = {
  id: 19,
  session_id: 77,
  human_interview_id: 7,
  mode: 'human',
  status: 'completed',
  interview_status: 'completed',
  purpose: 'actual',
  overall_score: 8.5,
  content_rating: 8,
  communication_rating: 9,
  next_round: 'yes',
  strengths: ['Clear system design', 'Strong SQL reasoning'],
  weaknesses: ['Discuss edge cases earlier'],
  advice: 'Walk through trade-offs before jumping to code.',
  speech_score: 7.2, // Even if present unexpectedly, HumanReportPage must hide AI speech/visual metrics
  visual_score: 8.1,
  human_feedback_json: {
    human_interview_id: 7,
    content_rating: 8,
    communication_rating: 9,
    next_round: 'yes',
    purpose: 'actual',
  },
  candidate_name: 'Jane Doe',
  target_role: 'Backend Engineer',
  started_at: '2026-12-20T10:00:00',
  ended_at: '2026-12-20T10:30:00',
  duration_seconds: 1800,
  completed_at: '2026-12-20T11:00:00',
};

const pendingReport = {
  id: null,
  session_id: 77,
  human_interview_id: 7,
  mode: 'human',
  status: 'pending',
  interview_status: 'completed',
  purpose: 'practice',
  overall_score: null,
  speech_score: null,
  visual_score: null,
  message: 'Interviewer feedback is pending. This page refreshes automatically.',
};

beforeEach(() => {
  vi.spyOn(reportApi, 'getHumanInterviewReport');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function renderReportPage(initialEntry = '/interview/human/report/7', pollIntervalMs = 20) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/interview/human/report/:humanInterviewId?"
          element={<HumanReportPage pollIntervalMs={pollIntervalMs} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('HumanReportPage', () => {
  it('polls while pending, renders completed report fields, hides speech/visual, and stops polling', async () => {
    let resolveCompleted;
    const completedPromise = new Promise((resolve) => {
      resolveCompleted = resolve;
    });
    reportApi.getHumanInterviewReport
      .mockResolvedValueOnce(pendingReport)
      .mockImplementationOnce(() => completedPromise);

    renderReportPage('/interview/human/report/7', 25);
    await screen.findByText('Report pending');
    screen.getByText('Practice');

    // Wait for the poll to trigger while still unresolved, then deliver completed report
    await waitFor(() => expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(2));
    resolveCompleted(completedReport);

    await screen.findByText('8.5 / 10');
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(2);
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledWith(77, '7');

    // Core human report fields rendered
    screen.getByText('8 / 10');
    screen.getByText('9 / 10');
    screen.getByText('Yes');
    expect(screen.getAllByText('Actual').length).toBeGreaterThanOrEqual(1);
    screen.getByText('Clear system design');
    screen.getByText('Strong SQL reasoning');
    screen.getByText('Discuss edge cases earlier');
    screen.getByText('Walk through trade-offs before jumping to code.');
    screen.getByText('Backend Engineer');
    screen.getByText('30 min 0 s');

    // AI-specific speech & visual scores must never appear
    expect(screen.queryByText(/7\.2/)).toBeNull();
    expect(screen.queryByText(/8\.1/)).toBeNull();
    expect(screen.queryByText(/speech/i)).toBeNull();
    expect(screen.queryByText(/visual/i)).toBeNull();

    // Ensure polling stopped after report became completed
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(2);
  });

  it('stops polling when unmounted while pending', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue(pendingReport);
    const { unmount } = renderReportPage('/interview/human/report/7', 30);
    await screen.findByText('Report pending');
    const callsBeforeUnmount = reportApi.getHumanInterviewReport.mock.calls.length;

    unmount();
    await new Promise((resolve) => setTimeout(resolve, 90));
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  it('shows empty state with Book Live Interview CTA and does not poll when no interview exists', async () => {
    vi.useFakeTimers();
    reportApi.getHumanInterviewReport.mockResolvedValue({
      ...pendingReport,
      human_interview_id: null,
      purpose: null,
      message: 'No submitted human interview feedback yet.',
    });

    renderReportPage('/interview/human/report', 5000);
    await act(async () => {
      await Promise.resolve();
    });

    screen.getByText('No human interview feedback yet');
    expect(screen.getByRole('link', { name: /Book Live Interview/i }).getAttribute('href')).toBe(
      '/interview/human/booking',
    );
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(1);
  });

  it('polls every 5000ms for valid pending interviews without duplicate timers and stops on error', async () => {
    vi.useFakeTimers();
    reportApi.getHumanInterviewReport
      .mockResolvedValueOnce(pendingReport)
      .mockResolvedValueOnce(pendingReport)
      .mockRejectedValueOnce(new Error('Server error'));

    renderReportPage('/interview/human/report/7', 5000);
    await act(async () => {
      await Promise.resolve();
    });
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(1);

    // No premature poll before 5000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(1);

    // Exactly one poll fires at 5000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(2);

    // Next poll at +5000ms errors and stops further polling
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(3);
    screen.getByRole('alert');
    screen.getByText('Server error');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(3);
  });

  it('handles API error and allows retry', async () => {
    reportApi.getHumanInterviewReport
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(completedReport);

    renderReportPage('/interview/human/report/7', 1000);
    await screen.findByRole('alert');
    screen.getByText('Network down');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('8.5 / 10');
    expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(2);
  });
});

describe('HumanInterviewCard', () => {
  it('links to the actual booking route, supports card click, and renders completed summary', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue(completedReport);
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<HumanInterviewCard sessionId={77} />} />
          <Route path="/interview/human/booking" element={<p>Booking route reached</p>} />
          <Route path="/interview/human/report" element={<p>Report route reached</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Latest score: 8.5 / 10');
    screen.getByRole('heading', { name: 'Live Interview' });
    screen.getByText('Purpose: Actual');
    screen.getByText('Next round: Yes');
    expect(screen.getByRole('link', { name: /Book Live Interview/i }).getAttribute('href')).toBe(
      '/interview/human/booking',
    );
    expect(screen.getByRole('link', { name: /View Human Report/i }).getAttribute('href')).toBe(
      '/interview/human/report',
    );

    // Clicking the card body opens the Module 4 booking flow
    fireEvent.click(screen.getByRole('heading', { name: 'Live Interview' }));
    await screen.findByText('Booking route reached');
  });

  it('navigates to human report link without hijacking click and fails gracefully on error', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValueOnce(pendingReport);
    const view = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<HumanInterviewCard sessionId={77} />} />
          <Route path="/interview/human/booking" element={<p>Booking route reached</p>} />
          <Route path="/interview/human/report/7" element={<p>Pending report route reached</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText(/Feedback pending/);
    const reportLink = screen.getByRole('link', { name: /View Human Report/i });
    expect(reportLink.getAttribute('href')).toBe('/interview/human/report/7');
    fireEvent.click(reportLink);
    await screen.findByText('Pending report route reached');
    view.unmount();

    reportApi.getHumanInterviewReport.mockRejectedValueOnce(new Error('Offline'));
    render(
      <MemoryRouter>
        <HumanInterviewCard sessionId={77} />
      </MemoryRouter>,
    );
    await waitFor(() => expect(reportApi.getHumanInterviewReport).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: /Book Live Interview/i }).getAttribute('href')).toBe(
      '/interview/human/booking',
    );
  });
});

describe('report presentation (no invented data)', () => {
  it('renders score cards with progress bars, section headings and detail tiles from real fields', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue(completedReport);
    renderReportPage();
    await screen.findByText('8.5 / 10');

    expect(screen.getByRole('heading', { level: 1, name: 'Prep-Pilot Human Interview Report' })).toBeTruthy();
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Overall score' }).getAttribute('aria-valuenow')).toBe('8.5');
    expect(screen.getByRole('progressbar', { name: 'Content rating' }).getAttribute('aria-valuenow')).toBe('8');
    expect(screen.getByRole('progressbar', { name: 'Communication rating' }).getAttribute('aria-valuenow')).toBe('9');
    ['Score summary', 'Strengths', 'Areas to improve', 'Advice'].forEach((name) =>
      expect(screen.getByRole('heading', { name })).toBeTruthy(),
    );
    expect(screen.getByText('Jane Doe')).toBeTruthy();
    expect(screen.getByText('Evaluated by your human interviewer on Prep-Pilot.')).toBeTruthy();
  });

  it('omits ratings, sections and tiles the report does not contain', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue({
      id: 4,
      status: 'completed',
      human_interview_id: 7,
      overall_score: null,
      strengths: [],
      weaknesses: ['  '],
      advice: '',
    });
    renderReportPage();
    await screen.findByText('Not scored');

    expect(screen.queryByText('Content rating')).toBeNull();
    expect(screen.queryByText('Communication rating')).toBeNull();
    expect(screen.queryByText('Next-round recommendation')).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    ['Strengths', 'Areas to improve', 'Advice'].forEach((name) =>
      expect(screen.queryByRole('heading', { name })).toBeNull(),
    );
    expect(screen.queryByText('Candidate')).toBeNull();
    expect(screen.queryByText('Target role')).toBeNull();
  });

  it('shows an awaiting-feedback badge and scheduled details for a pending report', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue({
      ...pendingReport,
      interview_status: 'in_progress',
      scheduled_start: '2026-12-20T10:00:00',
    });
    renderReportPage('/interview/human/report/7', 100000);
    await screen.findByText('Report pending');
    expect(screen.getByText('Awaiting feedback')).toBeTruthy();
    expect(screen.getByText('in progress')).toBeTruthy();
    expect(screen.getByText('Scheduled start')).toBeTruthy();
    expect(screen.queryByText('Completed at')).toBeNull();
  });

  it('retries from the styled error panel', async () => {
    reportApi.getHumanInterviewReport.mockRejectedValueOnce(new Error('Network down'));
    renderReportPage('/interview/human/report/7', 100000);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Network down/);
    expect(screen.queryByText('Completed')).toBeNull();
  });
});

describe('HumanInterviewCard presentation', () => {
  const renderCard = () =>
    render(
      <MemoryRouter>
        <HumanInterviewCard sessionId={77} />
      </MemoryRouter>,
    );

  it('shows only the heading and booking action when there is no report', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue({
      ...pendingReport,
      human_interview_id: null,
      purpose: null,
    });
    renderCard();
    await waitFor(() => expect(reportApi.getHumanInterviewReport).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'Live Interview' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /View Human Report/i })).toBeNull();
    expect(screen.queryByText(/Latest score/)).toBeNull();
    expect(screen.queryByText('Completed')).toBeNull();
    expect(screen.queryByText(/Feedback pending/)).toBeNull();
  });

  it('shows status badge, candidate, date and summary chips from the report', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue(completedReport);
    renderCard();
    await screen.findByText('Latest score: 8.5 / 10');
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByText('Jane Doe')).toBeTruthy();
    expect(screen.getByText(/20 Dec 2026/)).toBeTruthy();
    expect(screen.getByText('Purpose: Actual')).toBeTruthy();
    expect(screen.getByText('Next round: Yes')).toBeTruthy();
  });

  it('leaves out chips for fields the report lacks', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue({
      status: 'completed',
      human_interview_id: 7,
      overall_score: 6,
    });
    renderCard();
    await screen.findByText('Latest score: 6 / 10');
    expect(screen.queryByText(/Purpose:/)).toBeNull();
    expect(screen.queryByText(/Next round:/)).toBeNull();
    expect(screen.queryByText('Jane Doe')).toBeNull();
  });

  it('shows the pending badge with purpose and no score', async () => {
    reportApi.getHumanInterviewReport.mockResolvedValue(pendingReport);
    renderCard();
    await screen.findByText('Feedback pending • Practice');
    expect(screen.queryByText(/Latest score/)).toBeNull();
  });
});
