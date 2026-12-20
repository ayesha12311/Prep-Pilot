import { useEffect, useRef, useState } from 'react';

export const INTERVIEW_DURATION_SECONDS = 30 * 60;

function read(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) || null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the timer still runs, it just cannot survive a reload.
  }
}

const savedMs = (saved, durationSeconds = INTERVIEW_DURATION_SECONDS, allowPause = true) => {
  if (Number.isFinite(saved?.deadline)) {
    const left = saved.deadline - Date.now();
    if (left > 0) return left;
    return allowPause ? 0 : durationSeconds * 1000;
  }
  if (allowPause && Number.isFinite(saved?.remainingMs)) return saved.remainingMs;
  return durationSeconds * 1000;
};

const initialRemainingSeconds = ({ storageKey, serverDeadlineMs, durationSeconds, allowPause }) => {
  if (Number.isFinite(serverDeadlineMs)) {
    return Math.ceil(Math.max(0, serverDeadlineMs - Date.now()) / 1000);
  }
  return Math.ceil(savedMs(read(storageKey), durationSeconds, allowPause) / 1000);
};

// Countdown measured against the wall clock, so throttled background tabs stay accurate.
// For server-backed AI interviews (allowPause = false or serverDeadlineMs set), the
// wall-clock deadline is never frozen or extended by pause, reload, or leaving the tab.
export function useCountdown({
  storageKey,
  running,
  allowPause = true,
  serverDeadlineMs = null,
  durationSeconds = INTERVIEW_DURATION_SECONDS,
  onExpire,
}) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    initialRemainingSeconds({ storageKey, serverDeadlineMs, durationSeconds, allowPause })
  );
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;
  const expiredRef = useRef(false);

  useEffect(() => {
    expiredRef.current = false;
  }, [storageKey]);

  useEffect(() => {
    if (Number.isFinite(serverDeadlineMs)) {
      setSecondsLeft(Math.ceil(Math.max(0, serverDeadlineMs - Date.now()) / 1000));
      write(storageKey, { deadline: serverDeadlineMs });
    }
  }, [serverDeadlineMs, storageKey]);

  useEffect(() => {
    if (!running) return undefined;
    const deadline = Number.isFinite(serverDeadlineMs)
      ? serverDeadlineMs
      : Date.now() + savedMs(read(storageKey), durationSeconds, allowPause);
    write(storageKey, { deadline });
    let interval = null;
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setSecondsLeft(Math.ceil(left / 1000));
      if (left === 0 && !expiredRef.current) {
        expiredRef.current = true;
        clearInterval(interval);
        expireRef.current?.();
      }
    };
    interval = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    tick();
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      if (allowPause && !Number.isFinite(serverDeadlineMs)) {
        write(storageKey, { remainingMs: Math.max(0, deadline - Date.now()) });
      } else {
        write(storageKey, { deadline });
      }
    };
  }, [running, storageKey, allowPause, serverDeadlineMs, durationSeconds]);

  return secondsLeft;
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}
