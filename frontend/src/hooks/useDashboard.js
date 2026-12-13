import { useEffect, useState } from 'react';
import { api } from '../services/api';

export function useResult(sessionId, load, key) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (sessionId == null) return;
    let active = true;
    load(sessionId).then(
      data => { if (active) setResult({ sessionId, key, attempt, data }); },
      () => { if (active) setResult({ sessionId, key, attempt, failed: true }); },
    );
    return () => { active = false; };
  }, [sessionId, key, attempt, load]);

  const current = result?.key === key && result?.sessionId === sessionId && result?.attempt === attempt ? result : null;
  return {
    ...current,
    placeholder: !current ? 'Loading…' : current.failed ? 'Unavailable' : null,
    retry: () => setAttempt(n => n + 1),
  };
}

export function useDashboard(sessionId, key) {
  const result = useResult(sessionId, api.getDashboard, key);
  const data = result.data;
  const score = data?.completed_modules_count > 0 && Number.isFinite(data.overall_readiness_score)
    ? data.overall_readiness_score
    : null;
  return {
    ...result,
    score,
    readiness: result.placeholder ?? (score == null ? 'No scores yet' : `${score}%`),
  };
}
