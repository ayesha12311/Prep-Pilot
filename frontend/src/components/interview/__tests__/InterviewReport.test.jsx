import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import InterviewReport from '../InterviewReport';
import { api } from '../../../services/api';

vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ sessionId: 42 }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function openReport() {
  render(<MemoryRouter initialEntries={['/interview/report/93']}>
    <Routes><Route path="/interview/report/:interviewId" element={<InterviewReport />} /></Routes>
  </MemoryRouter>);
}

it('keeps zero, renders follow-ups and hides missing metrics', async () => {
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue({
    status: 'finished', overall_score: 0, speech_score: null, visual_score: null,
    per_question: [{ question_text: 'Why?', answer: 'Example', follow_ups: [
      { transcript: 'More detail', probe_type: 'clarify', comm_notes: 'Clear explanation' },
    ] }],
  });
  openReport();
  expect(screen.getByRole('status').textContent).toContain('Loading');
  await screen.findByText('0 / 10');
  expect(api.getInterviewReport).toHaveBeenCalledWith(42, '93');
  screen.getByText('More detail');
  screen.getByText('Clear explanation');
  expect(screen.queryByText(/Speech|Visual/)).toBeNull();
});

it('reviews only answered turns in question order and averages each available score independently', async () => {
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue({
    status: 'finished', overall_score: 6.1,
    strengths: ['Examples'], weaknesses: ['Pacing'], advice: 'Pause between ideas.',
    per_question: [
      { order_index: 9, question_text: 'Last?', answer: 'Last answer', content_score: 7, comm_score: null },
      { order_index: 2, question_text: 'Skipped?', answer: '   ', content_score: 10 },
      { order_index: 8, question_text: 'Unasked?', answer: null },
      { order_index: 3, question_text: 'First?', answer: 'First answer', content_score: 0, comm_score: 9,
        follow_ups: [
          { transcript: 'Detail A', content_score: null, comm_score: 6 },
          { transcript: ' ', content_score: 10, comm_score: 10 },
          { transcript: 'Detail B', content_score: 3, comm_score: '5' },
        ] },
    ],
  });
  openReport();
  await screen.findByText('6.1 / 10');
  expect(screen.getByText('Answers').nextElementSibling.textContent).toBe('4');
  expect(screen.getByText('Average content').nextElementSibling.textContent).toBe('3.3 / 10');
  expect(screen.getByText('Average communication').nextElementSibling.textContent).toBe('7.5 / 10');
  expect(screen.getAllByRole('heading', { level: 2 }).map(el => el.textContent)).toEqual([
    'Score summary', 'Strengths', 'Areas to improve', 'Recommendations', 'Question-by-question review',
  ]);
  const articles = screen.getAllByRole('article');
  expect(articles).toHaveLength(2);
  expect(articles[0].textContent).toMatch(/1\. First\?.*Follow-up 1.*Detail A.*Follow-up 2.*Detail B/);
  expect(articles[1].textContent).toContain('2. Last?');
  expect(screen.queryByText(/No answer recorded|Skipped|Unasked/)).toBeNull();
});

it('allows retry and distinguishes a finished unscored report from pending', async () => {
  vi.spyOn(api, 'getInterviewReport').mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ status: 'finished', overall_score: null,
      per_question: [{ question_text: 'Unused?', answer: null, follow_ups: [{ transcript: ' ' }] }] });
  openReport();
  fireEvent.click(await screen.findByText('Try again'));
  await screen.findByText('Not scored');
  screen.getByText(/before any answers were recorded/);
  expect(screen.queryByText('Question-by-question review')).toBeNull();
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByText('Duration')).toBeNull();
  expect(screen.queryByText('Candidate')).toBeNull();
});

it('shows pending before scoring', async () => {
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue({ status: 'in_progress' });
  openReport();
  await screen.findByText(/Report pending/);
  expect(screen.queryByText('Download PDF')).toBeNull();
  expect(screen.queryByText('Not scored')).toBeNull();
});

it('shows only stored header fields and places optional results after the review', async () => {
  vi.spyOn(api, 'getInterviewReport').mockResolvedValue({
    status: 'finished', candidate_name: 'Priya Shah', target_role: 'Analyst', id: 203,
    started_at: '2026-02-12T10:30:00', mode: 'ai', duration_seconds: 3705,
    per_question: [{ question_text: 'When?', answer: 'Today', visual_metrics: { posture_stability: 0 },
      follow_ups: [{ transcript: 'This morning', speech_metrics: { wpm: 117, filler_count: 0 } }] }],
  });
  openReport();
  await screen.findByText('Priya Shah');
  expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/interview');
  screen.getByRole('button', { name: 'Download PDF' });
  screen.getByText('Prep-Pilot Interview Assessment Report');
  screen.getByText('Analyst');
  screen.getByText('AI interview');
  screen.getByText('1 h 1 min 45 s');
  screen.getByText('203');
  screen.getByText(/Feb 2026/);
  screen.getByText('Scores are AI-generated and intended for practice.');
  expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual([
    'Score summary', 'Question-by-question review', 'Posture and visual results', 'Speech results',
  ]);
  expect(screen.getByText(/Posture stability/).nextElementSibling.textContent).toBe('0');
  expect(screen.getByText(/Words per minute/).nextElementSibling.textContent).toBe('117');
  expect(screen.queryByText('Average content')).toBeNull();
});
