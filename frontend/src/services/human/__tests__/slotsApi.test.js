import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelInterviewerSlot, createInterviewerSlot, listInterviewerSlots } from '../slotsApi';

const ok = (body) => ({ ok: true, json: async () => body });
const fail = (status, body) => ({ ok: false, status, json: async () => body });

describe('slotsApi', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('creates a slot with a UTC ISO start time and optional duration', async () => {
    localStorage.setItem('prep_pilot_token', 'jwt-1');
    fetch.mockResolvedValueOnce(ok({ slot_id: 3 }));
    const result = await createInterviewerSlot('2030-01-02T10:00:00+05:30', 45);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/interview\/human\/interviewer\/slots$/);
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer jwt-1' });
    expect(JSON.parse(options.body)).toEqual({ start_time: '2030-01-02T04:30:00.000Z', duration_minutes: 45 });
    expect(result).toEqual({ slot_id: 3 });
  });

  it('omits duration when not provided and rejects an invalid date without calling the API', async () => {
    fetch.mockResolvedValueOnce(ok({}));
    await createInterviewerSlot(new Date('2030-01-02T00:00:00Z'));
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ start_time: '2030-01-02T00:00:00.000Z' });

    await expect(createInterviewerSlot('not-a-date')).rejects.toThrow('Invalid slot start time.');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('lists slots with an optional status filter', async () => {
    fetch.mockResolvedValue(ok([]));
    await listInterviewerSlots();
    await listInterviewerSlots('open');
    expect(fetch.mock.calls[0][0]).toMatch(/slots$/);
    expect(fetch.mock.calls[1][0]).toMatch(/slots\?status=open$/);
    expect(fetch.mock.calls[0][1].method).toBe('GET');
    expect(fetch.mock.calls[0][1].headers).toEqual({});
  });

  it('cancels a slot by id and validates the id', async () => {
    fetch.mockResolvedValueOnce(ok({ status: 'cancelled' }));
    await cancelInterviewerSlot(12);
    expect(fetch.mock.calls[0][0]).toMatch(/slots\/12$/);
    expect(fetch.mock.calls[0][1].method).toBe('DELETE');

    await expect(cancelInterviewerSlot('abc')).rejects.toThrow('Invalid or missing slot ID.');
    await expect(cancelInterviewerSlot(null)).rejects.toThrow('Invalid or missing slot ID.');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('surfaces the shared {error, code} contract with status', async () => {
    fetch.mockResolvedValueOnce(fail(409, { error: 'This slot overlaps one of your existing slots.', code: 'SLOT_OVERLAP' }));
    await expect(createInterviewerSlot('2030-01-02T10:00:00Z')).rejects.toMatchObject({
      message: 'This slot overlaps one of your existing slots.',
      status: 409,
      code: 'SLOT_OVERLAP',
    });
  });

  it('falls back to a default message when the error body is unreadable', async () => {
    fetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => { throw new Error('bad'); } });
    await expect(listInterviewerSlots()).rejects.toMatchObject({ message: 'Could not load your slots.', status: 500 });
  });
});
