import React, { useCallback, useEffect, useState } from 'react';
import {
  cancelInterviewerSlot,
  createInterviewerSlot,
  listInterviewerSlots,
} from '../../../services/human/slotsApi';

const DURATIONS = [15, 30, 45, 60, 90];

const STATUS_STYLES = {
  open: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  booked: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300',
  cancelled: 'bg-slate-200 text-slate-600 dark:bg-slate-700/60 dark:text-slate-400',
};

const inputClass =
  'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-[#0b0f1a] dark:text-slate-100';

function formatRange(slot) {
  const start = new Date(slot.start_time);
  const end = new Date(slot.end_time);
  const date = start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = (d) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${date}, ${time(start)} – ${time(end)}`;
}

export default function InterviewerSlotsPage() {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [startValue, setStartValue] = useState('');
  const [duration, setDuration] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setSlots(await listInterviewerSlots());
    } catch (err) {
      setLoadError(err.message || 'Could not load your slots.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (event) => {
    event.preventDefault();
    setFormError('');
    setNotice('');
    if (!startValue) {
      setFormError('Choose a start date and time.');
      return;
    }
    const start = new Date(startValue); // datetime-local is the viewer's local time
    if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
      setFormError('Slot start time must be in the future.');
      return;
    }
    setSubmitting(true);
    try {
      await createInterviewerSlot(start, duration);
      setStartValue('');
      setNotice('Slot published.');
      await load();
    } catch (err) {
      setFormError(err.message || 'Could not create the slot.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (slotId) => {
    setFormError('');
    setNotice('');
    setCancellingId(slotId);
    try {
      await cancelInterviewerSlot(slotId);
      setNotice('Slot cancelled.');
      await load();
    } catch (err) {
      setFormError(err.message || 'Could not cancel the slot.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Interviewer Slots</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Publish times when candidates can book a live interview with you. Times are shown in your local time zone.
        </p>
        <p className="mt-2 text-xs text-amber-700 dark:text-amber-400" role="note">
          Development limitation: interviewer sign-in is not implemented yet, so this page acts as a fixed demo interviewer.
        </p>

        <form onSubmit={handleCreate} className="mt-5 grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-end" noValidate>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Start date and time
            <input
              type="datetime-local"
              value={startValue}
              onChange={(e) => setStartValue(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Duration
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputClass}>
              {DURATIONS.map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Publishing…' : 'Publish slot'}
          </button>
        </form>

        {formError && (
          <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">{formError}</p>
        )}
        {notice && (
          <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111625]">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Your slots</h2>

        {loading && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Loading your slots…</p>}

        {!loading && loadError && (
          <div role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">
            {loadError}{' '}
            <button type="button" onClick={load} className="font-semibold underline">Retry</button>
          </div>
        )}

        {!loading && !loadError && slots.length === 0 && (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            You have not published any slots yet.
          </p>
        )}

        {!loading && !loadError && slots.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {slots.map((slot) => (
              <li key={slot.slot_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{formatRange(slot)}</p>
                  <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[slot.status] || STATUS_STYLES.cancelled}`}>
                    {slot.status}
                  </span>
                </div>
                {slot.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => handleCancel(slot.slot_id)}
                    disabled={cancellingId === slot.slot_id}
                    className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/10"
                  >
                    {cancellingId === slot.slot_id ? 'Cancelling…' : 'Cancel slot'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
