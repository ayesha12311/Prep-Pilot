const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? '/api/v1' : 'http://127.0.0.1:8000/api/v1');

function authHeaders(extra = {}) {
  const token = localStorage.getItem('prep_pilot_token');
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

function requirePositiveInt(value, label) {
  if (value === null || value === undefined) {
    throw new Error(`Invalid or missing ${label}.`);
  }
  const normalized = String(value).trim();
  if (!/^[1-9]\d*$/.test(normalized)) {
    throw new Error(`Invalid or missing ${label}.`);
  }
  return normalized;
}

async function readResponse(res, fallback) {
  if (res.ok) return res.json();
  const body = await res.json().catch(() => null);
  const message = body?.error || body?.detail?.error || body?.detail?.message || body?.detail;
  const error = new Error(typeof message === 'string' ? message : fallback);
  error.status = res.status;
  if (body?.code || body?.detail?.code) {
    error.code = body?.code || body?.detail?.code;
  }
  throw error;
}

export async function getPendingFeedback() {
  const res = await fetch(`${API_BASE_URL}/interview/human/interviewer/feedback/pending`, {
    method: 'GET',
    headers: authHeaders(),
  });
  return readResponse(res, 'Could not load pending feedback.');
}

export async function getHumanFeedback(humanInterviewId) {
  const validId = requirePositiveInt(humanInterviewId, 'human interview ID');
  const res = await fetch(`${API_BASE_URL}/interview/human/interviewer/feedback/${validId}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  return readResponse(res, 'Could not load feedback.');
}

export async function saveHumanFeedbackDraft(humanInterviewId, payload) {
  const validId = requirePositiveInt(humanInterviewId, 'human interview ID');
  const res = await fetch(`${API_BASE_URL}/interview/human/interviewer/feedback/${validId}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return readResponse(res, 'Could not save feedback draft.');
}

export async function submitHumanFeedback(humanInterviewId, payload) {
  const validId = requirePositiveInt(humanInterviewId, 'human interview ID');
  const res = await fetch(`${API_BASE_URL}/interview/human/interviewer/feedback/${validId}/submit`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return readResponse(res, 'Could not submit feedback.');
}
