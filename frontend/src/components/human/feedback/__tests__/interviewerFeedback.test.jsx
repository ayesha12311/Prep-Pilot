import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import * as feedbackApi from '../../../../services/human/feedbackApi';
import InterviewerFeedbackPage from '../InterviewerFeedbackPage';

const DRAFT_RESPONSE = {
  id: 5,
  human_interview_id: 14,
  overall_rating: 7,
  content_rating: 6,
  communication_rating: 8,
  strengths: 'Clear explanation',
  areas_to_improve: 'Check boundary conditions',
  advice: 'Practice complexity analysis',
  next_round: 'maybe',
  status: 'draft',
  updated_at: '2026-12-20T10:00:00Z',
  submitted_at: null,
};

const SUBMITTED_RESPONSE = {
  ...DRAFT_RESPONSE,
  overall_rating: 8,
  next_round: 'yes',
  status: 'submitted',
  submitted_at: '2026-12-20T10:05:00Z',
};

function renderPage(initialEntry = '/interview/human/feedback', autosaveDelayMs = 12000) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/interview/human/feedback/:humanInterviewId?"
          element={<InterviewerFeedbackPage autosaveDelayMs={autosaveDelayMs} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.spyOn(feedbackApi, 'getPendingFeedback');
  vi.spyOn(feedbackApi, 'getHumanFeedback');
  vi.spyOn(feedbackApi, 'saveHumanFeedbackDraft');
  vi.spyOn(feedbackApi, 'submitHumanFeedback');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('InterviewerFeedbackPage', () => {
  it('renders pending feedback queue and links to each interview form', async () => {
    feedbackApi.getPendingFeedback.mockResolvedValueOnce([
      {
        human_interview_id: 14,
        session_id: 77,
        purpose: 'actual',
        scheduled_start: '2026-12-18T10:00:00Z',
        ended_at: '2026-12-18T10:30:00Z',
        feedback_due_at: '2026-12-19T10:30:00Z',
        feedback_status: 'draft',
      },
      {
        human_interview_id: 15,
        session_id: 88,
        purpose: 'practice',
        scheduled_start: '2026-12-20T10:00:00Z',
        ended_at: '2026-12-20T10:30:00Z',
        feedback_due_at: '2026-12-28T10:30:00Z',
        feedback_status: null,
      },
    ]);

    renderPage('/interview/human/feedback');
    await screen.findByText('Interview #14');
    screen.getByText('Interview #15');
    screen.getByText('Draft saved');
    screen.getByText('Not started');
    screen.getByText('Overdue');
    expect(screen.getByRole('link', { name: /Continue draft/i }).getAttribute('href')).toBe(
      '/interview/human/feedback/14',
    );
    expect(screen.getByRole('link', { name: /Write feedback/i }).getAttribute('href')).toBe(
      '/interview/human/feedback/15',
    );
  });

  it('shows empty state when no feedback is pending', async () => {
    feedbackApi.getPendingFeedback.mockResolvedValueOnce([]);
    renderPage('/interview/human/feedback');
    await screen.findByText('All caught up');
  });

  it('loads existing draft into the form when reopened', async () => {
    feedbackApi.getHumanFeedback.mockResolvedValueOnce(DRAFT_RESPONSE);
    renderPage('/interview/human/feedback/14');

    await screen.findByDisplayValue('Clear explanation');
    screen.getByDisplayValue('Check boundary conditions');
    screen.getByDisplayValue('Practice complexity analysis');
    expect(screen.getByRole('radio', { name: 'Overall rating 7 out of 10' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Maybe' }).getAttribute('aria-checked')).toBe('true');
  });

  it('opens an empty editable form when GET returns 404 FEEDBACK_NOT_FOUND', async () => {
    const err = new Error('Feedback not found');
    err.status = 404;
    err.code = 'FEEDBACK_NOT_FOUND';
    feedbackApi.getHumanFeedback.mockRejectedValueOnce(err);

    renderPage('/interview/human/feedback/22');
    await screen.findByLabelText(/Strengths/i);
    expect(screen.getByLabelText(/Strengths/i).value).toBe('');
    expect(screen.getByRole('button', { name: /Submit feedback/i })).toBeTruthy();
  });

  it('debounces draft autosave, shows Saving/Saved, and stops autosaving after submit', async () => {
    vi.useFakeTimers();
    const err = new Error('Feedback not found');
    err.status = 404;
    err.code = 'FEEDBACK_NOT_FOUND';
    feedbackApi.getHumanFeedback.mockResolvedValueOnce(DRAFT_RESPONSE);

    let resolveDraft;
    feedbackApi.saveHumanFeedbackDraft.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDraft = resolve;
        }),
    );
    feedbackApi.submitHumanFeedback.mockResolvedValueOnce(SUBMITTED_RESPONSE);

    renderPage('/interview/human/feedback/14', 12000);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Rapid edits reset the debounce timer so only one API call fires
    const strengthsInput = screen.getByLabelText(/Strengths/i);
    fireEvent.change(strengthsInput, { target: { value: 'First edit' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(feedbackApi.saveHumanFeedbackDraft).not.toHaveBeenCalled();

    fireEvent.change(strengthsInput, { target: { value: 'Second edit' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11999);
    });
    expect(feedbackApi.saveHumanFeedbackDraft).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(feedbackApi.saveHumanFeedbackDraft).toHaveBeenCalledTimes(1);
    expect(feedbackApi.saveHumanFeedbackDraft).toHaveBeenCalledWith(
      '14',
      expect.objectContaining({ strengths: 'Second edit' }),
    );
    screen.getByText('Saving...');

    await act(async () => {
      resolveDraft({ ...DRAFT_RESPONSE, strengths: 'Second edit' });
      await Promise.resolve();
    });
    screen.getByText(/Saved/);

    // Edit again, then submit before autosave fires -> timer cancelled, read-only state
    fireEvent.click(screen.getByRole('radio', { name: 'Overall rating 8 out of 10' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Submit feedback/i }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(feedbackApi.submitHumanFeedback).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Feedback submitted')).toBeTruthy();
    expect(screen.getByLabelText(/Strengths/i).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Submit feedback/i })).toBeNull();

    // Advance past autosave window -> must NOT autosave after submission
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(feedbackApi.saveHumanFeedbackDraft).toHaveBeenCalledTimes(1);
  });

  it('validates required fields before submitting', async () => {
    const err = new Error('Feedback not found');
    err.status = 404;
    err.code = 'FEEDBACK_NOT_FOUND';
    feedbackApi.getHumanFeedback.mockRejectedValueOnce(err);

    renderPage('/interview/human/feedback/30');
    await screen.findByRole('button', { name: /Submit feedback/i });
    fireEvent.click(screen.getByRole('button', { name: /Submit feedback/i }));

    await screen.findByText('Overall rating must be an integer from 1 to 10.');
    screen.getByText('Content rating must be an integer from 1 to 10.');
    screen.getByText('Communication rating must be an integer from 1 to 10.');
    screen.getByText('Strengths are required.');
    screen.getByText('Areas to improve are required.');
    screen.getByText('Specific advice is required.');
    screen.getByText('Please select Yes, No, or Maybe.');
    expect(feedbackApi.submitHumanFeedback).not.toHaveBeenCalled();
  });

  it('shows error banner on 403 unauthorized interviewer', async () => {
    const err = new Error('You are not authorized to access feedback for this interview.');
    err.status = 403;
    err.code = 'FORBIDDEN_INTERVIEWER';
    feedbackApi.getHumanFeedback.mockRejectedValueOnce(err);

    renderPage('/interview/human/feedback/99');
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('not authorized'),
    );
    expect(screen.queryByRole('button', { name: /Submit feedback/i })).toBeNull();
  });
});
