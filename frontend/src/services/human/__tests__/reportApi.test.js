import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getHumanInterviewReport } from '../reportApi';

describe('reportApi.getHumanInterviewReport', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('requests the correct GET endpoint with dynamic sessionId and Bearer JWT', async () => {
    localStorage.setItem('prep_pilot_token', 'jwt-token-abc');
    const payload = {
      id: 19,
      session_id: 77,
      human_interview_id: 7,
      mode: 'human',
      status: 'completed',
      overall_score: 8.5,
    };
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => payload,
    });

    const result = await getHumanInterviewReport(77);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/interview\/human\/report\/77$/);
    expect(options.method).toBe('GET');
    expect(options.headers).toEqual({ Authorization: 'Bearer jwt-token-abc' });
    expect(result).toEqual(payload);
  });

  it('appends human_interview_id query parameter when provided', async () => {
    localStorage.setItem('prep_pilot_token', 'jwt-token-xyz');
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'pending', session_id: 42, human_interview_id: 15 }),
    });

    const result = await getHumanInterviewReport(42, 15);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/interview\/human\/report\/42\?human_interview_id=15$/);
    expect(options.method).toBe('GET');
    expect(result).toEqual({ status: 'pending', session_id: 42, human_interview_id: 15 });
  });

  it('returns pending report responses accurately', async () => {
    const pending = {
      id: null,
      session_id: 55,
      human_interview_id: 9,
      mode: 'human',
      status: 'pending',
      speech_score: null,
      visual_score: null,
      message: 'Interviewer feedback is pending.',
    };
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => pending,
    });

    const result = await getHumanInterviewReport(55);
    expect(result).toEqual(pending);
  });

  it('throws an Error with status and code on HTTP error JSON ({ error, code })', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Session with ID 77 not found.', code: 'SESSION_NOT_FOUND' }),
    });

    await expect(getHumanInterviewReport(77)).rejects.toMatchObject({
      message: 'Session with ID 77 not found.',
      status: 404,
      code: 'SESSION_NOT_FOUND',
    });
  });

  it('handles HTTP errors with detail fallback or unreadable JSON body', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ detail: 'Not authenticated' }),
    });

    await expect(getHumanInterviewReport(77)).rejects.toMatchObject({
      message: 'Not authenticated',
      status: 401,
    });

    fetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error('Invalid JSON');
      },
    });

    await expect(getHumanInterviewReport(77)).rejects.toMatchObject({
      message: 'Could not load human interview report.',
      status: 500,
    });
  });

  it('propagates network failures from fetch', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(getHumanInterviewReport(77)).rejects.toThrow('Failed to fetch');
  });

  it.each([undefined, null, '', '   ', 'undefined', NaN, 0, -1, 'abc'])(
    'rejects missing or invalid session ID (%s) without calling fetch',
    async (badId) => {
      await expect(getHumanInterviewReport(badId)).rejects.toThrow(/session ID/i);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('omits Authorization header cleanly when no token is stored', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'pending', session_id: 77 }),
    });

    await getHumanInterviewReport(77);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [, options] = fetch.mock.calls[0];
    expect(options.headers).toEqual({});
  });
});
