const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? '/api/v1' : 'http://127.0.0.1:8000/api/v1');

function authHeaders(extra = {}) {
  const token = localStorage.getItem('prep_pilot_token');
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

function requireSession(sessionId) {
  if (sessionId === null || sessionId === undefined) {
    throw new Error('Invalid or missing session ID.');
  }
  const normalized = String(sessionId).trim();
  if (!/^[1-9]\d*$/.test(normalized)) {
    throw new Error('Invalid or missing session ID.');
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

export async function getHumanInterviewReport(sessionId, humanInterviewId = null) {
  const validSessionId = requireSession(sessionId);
  const params = new URLSearchParams();
  if (humanInterviewId !== null && humanInterviewId !== undefined && humanInterviewId !== '') {
    params.set('human_interview_id', String(humanInterviewId));
  }
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${API_BASE_URL}/interview/human/report/${validSessionId}${query}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  return readResponse(res, 'Could not load human interview report.');
}
