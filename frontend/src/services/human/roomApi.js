const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ||
  (import.meta.env?.DEV ? '/api/v1' : 'http://127.0.0.1:8000/api/v1');

async function requestRoom(humanInterviewId, action = '') {
  const id = String(humanInterviewId).trim();
  if (!/^[1-9]\d*$/.test(id)) {
    throw Object.assign(new Error('Invalid interview ID.'), { code: 'INTERVIEW_NOT_FOUND' });
  }
  const token = localStorage.getItem('prep_pilot_token');
  const res = await fetch(`${API_BASE_URL}/interview/human/room/${id}${action}`, {
    method: action ? 'POST' : 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (res.ok) return res.json();
  const body = await res.json().catch(() => null);
  const message = body?.error || body?.detail?.error || body?.detail?.message || body?.detail;
  const error = new Error(typeof message === 'string' ? message : 'Could not reach the interview room.');
  error.status = res.status;
  error.code = body?.code || body?.detail?.code;
  throw error;
}

export const getRoomJoinInfo = id => requestRoom(id);
export const startRoom = id => requestRoom(id, '/start');
export const endRoom = id => requestRoom(id, '/end');
