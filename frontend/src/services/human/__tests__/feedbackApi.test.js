import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getHumanFeedback,
  getPendingFeedback,
  saveHumanFeedbackDraft,
  submitHumanFeedback,
} from '../feedbackApi';

describe('feedbackApi', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('calls GET /interviewer/feedback/pending with auth header', async () => {
    localStorage.setItem('prep_pilot_token', 'tok-123');
    fetch.mockResolvedValueOnce({ ok: true, json: async () => [{ human_interview_id: 12 }] });

    const data = await getPendingFeedback();
    expect(data).toEqual([{ human_interview_id: 12 }]);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/interview\/human\/interviewer\/feedback\/pending$/);
    expect(options.method).toBe('GET');
    expect(options.headers).toEqual({ Authorization: 'Bearer tok-123' });
  });

  it('calls GET, PUT, and POST for a specific humanInterviewId', async () => {
    localStorage.setItem('prep_pilot_token', 'tok-xyz');
    fetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 1, status: 'draft' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 1, status: 'draft', overall_rating: 7 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 1, status: 'submitted' }) });

    await getHumanFeedback(42);
    await saveHumanFeedbackDraft(42, { overall_rating: 7 });
    await submitHumanFeedback(42, { overall_rating: 8, next_round: 'yes' });

    expect(fetch.mock.calls[0][0]).toMatch(/\/interview\/human\/interviewer\/feedback\/42$/);
    expect(fetch.mock.calls[0][1].method).toBe('GET');

    expect(fetch.mock.calls[1][0]).toMatch(/\/interview\/human\/interviewer\/feedback\/42$/);
    expect(fetch.mock.calls[1][1].method).toBe('PUT');
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ overall_rating: 7 });

    expect(fetch.mock.calls[2][0]).toMatch(/\/interview\/human\/interviewer\/feedback\/42\/submit$/);
    expect(fetch.mock.calls[2][1].method).toBe('POST');
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ overall_rating: 8, next_round: 'yes' });
  });

  it('surfaces backend { error, code } payloads cleanly', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: 'Forbidden interviewer', code: 'FORBIDDEN_INTERVIEWER' }),
    });

    await expect(getHumanFeedback(9)).rejects.toMatchObject({
      message: 'Forbidden interviewer',
      status: 403,
      code: 'FORBIDDEN_INTERVIEWER',
    });
  });

  it.each([undefined, null, '', 0, -2, 'abc'])('rejects invalid humanInterviewId (%s)', async (badId) => {
    await expect(getHumanFeedback(badId)).rejects.toThrow(/human interview ID/i);
    await expect(saveHumanFeedbackDraft(badId, {})).rejects.toThrow(/human interview ID/i);
    await expect(submitHumanFeedback(badId, {})).rejects.toThrow(/human interview ID/i);
    expect(fetch).not.toHaveBeenCalled();
  });
});
