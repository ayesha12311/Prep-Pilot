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

const savedMs = (saved) => {
  if (Number.isFinite(saved?.deadline)) return Math.max(0, saved.deadline - Date.now());
  if (Number.isFinite(saved?.remainingMs)) return saved.remainingMs;
  return INTERVIEW_DURATION_SECONDS * 1000;
};

// Countdown measured against the wall clock, so throttled background tabs stay accurate.
// While `running`, the end time is stored; otherwise the time left is stored.
export function useCountdown({ storageKey, running, onExpire }) {
  const [secondsLeft, setSecondsLeft] = useState(() => Math.ceil(savedMs(read(storageKey)) / 1000));
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;

  useEffect(() => {
    if (!running) return undefined;
    const deadline = Date.now() + savedMs(read(storageKey));
    write(storageKey, { deadline });
    let expired = false;
    let interval = null;
    const tick = () => {
      const left = Math.max(0, deadline - Date.now());
      setSecondsLeft(Math.ceil(left / 1000));
      if (left === 0 && !expired) {
        expired = true;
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
      write(storageKey, { remainingMs: Math.max(0, deadline - Date.now()) });
    };
  }, [running, storageKey]);

  return secondsLeft;
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}
