// Finished interviews, kept in this browser only: the backend has no history endpoint.
const LIMIT = 20;
const historyKey = (sessionId) => `prep_pilot_interview_history_${sessionId ?? 'anonymous'}`;

export function readHistory(sessionId) {
  try {
    const list = JSON.parse(localStorage.getItem(historyKey(sessionId)));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function addHistory(sessionId, entry) {
  try {
    const rest = readHistory(sessionId).filter((item) => item.id !== entry.id);
    localStorage.setItem(historyKey(sessionId), JSON.stringify([entry, ...rest].slice(0, LIMIT)));
  } catch {
    // Storage full or blocked: the interview result is still shown on screen.
  }
}
