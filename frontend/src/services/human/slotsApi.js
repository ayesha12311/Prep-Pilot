const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? '/api/v1' : 'http://127.0.0.1:8000/api/v1');

const SLOTS_URL = `${API_BASE_URL}/interview/human/interviewer/slots`;

function authHeaders(extra = {}) {
  const token = localStorage.getItem('prep_pilot_token');
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

function requireSlotId(slotId) {
  const normalized = String(slotId ?? '').trim();
  if (!/^[1-9]\d*$/.test(normalized)) {
    throw new Error('Invalid or missing slot ID.');
  }
  return normalized;
}

async function readResponse(res, fallback) {
  if (res.ok) return res.json();
  const body = await res.json().catch(() => null);
  const message = body?.error || body?.detail?.error || body?.detail?.message || body?.detail;
  const error = new Error(typeof message === 'string' ? message : fallback);
  error.status = res.status;
  const code = body?.code || body?.detail?.code;
  if (code) error.code = code;
  throw error;
}

// NOTE: interviewer authentication is a development-only stub on the backend
// (fixed interviewer id, no token check). The Bearer header is sent anyway so
// this keeps working when real interviewer auth lands.

/** @param {string|Date} startTime ISO string or Date (sent as UTC ISO). */
export async function createInterviewerSlot(startTime, durationMinutes = null) {
  const date = startTime instanceof Date ? startTime : new Date(startTime);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid slot start time.');
  }
  const payload = { start_time: date.toISOString() };
  if (durationMinutes !== null && durationMinutes !== undefined && durationMinutes !== '') {
    payload.duration_minutes = Number(durationMinutes);
  }
  const res = await fetch(SLOTS_URL, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return readResponse(res, 'Could not create the slot.');
}

export async function listInterviewerSlots(status = null) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await fetch(`${SLOTS_URL}${query}`, { method: 'GET', headers: authHeaders() });
  return readResponse(res, 'Could not load your slots.');
}

export async function cancelInterviewerSlot(slotId) {
  const id = requireSlotId(slotId);
  const res = await fetch(`${SLOTS_URL}/${id}`, { method: 'DELETE', headers: authHeaders() });
  return readResponse(res, 'Could not cancel the slot.');
}
