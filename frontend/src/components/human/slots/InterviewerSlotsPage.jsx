import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, CalendarDays, CheckCircle2, Clock, Hourglass, Info, Layers, Plus, RefreshCw, Send, Users, X } from 'lucide-react';
import {
  cancelInterviewerSlot,
  createInterviewerSlot,
  listInterviewerSlots,
} from '../../../services/human/slotsApi';
import { Button, Card, EmptyState, PageHeader, StatusBadge, inputClass } from '../ui/HumanUI';
import MonthCalendar, { toDateKey } from '../ui/MonthCalendar';

const DURATIONS = [15, 30, 45, 60, 90];

const STATUS_TONES = { open: 'success', booked: 'info', cancelled: 'danger', expired: 'orange' };
const STATUS_LABELS = { open: 'Available', booked: 'Booked', cancelled: 'Cancelled', expired: 'Expired' };

// An open slot whose end time has passed is shown as expired (derived, not stored).
const displayStatus = (slot, now) =>
  slot.status === 'open' && new Date(slot.end_time).getTime() < now ? 'expired' : slot.status;

function slotParts(slot) {
  const start = new Date(slot.start_time);
  const end = new Date(slot.end_time);
  const time = (d) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return {
    date: start.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    start: time(start),
    end: time(end),
    minutes: Math.round((end.getTime() - start.getTime()) / 60000),
    published: slot.created_at ? new Date(slot.created_at).toLocaleString() : null,
  };
}

// One compact card: time range + status, date and duration, then Cancel / View Details.
// "View Details" expands the fields the API actually returns for the slot.
function SlotCard({ slot, status, onCancel, cancelling }) {
  const [showDetails, setShowDetails] = useState(false);
  const parts = slotParts(slot);
  const detailsId = `slot-details-${slot.slot_id}`;
  return (
    <li
      data-slot-id={slot.slot_id}
      className="flex min-w-0 shrink-0 snap-start flex-col rounded-xl border border-violet-100 bg-white p-2.5 shadow-sm transition hover:border-violet-300 hover:shadow-md dark:border-slate-800 dark:bg-[#0b0f1a] dark:hover:border-violet-500/40"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-bold text-slate-900 dark:text-slate-100">
          {parts.start} – {parts.end}
        </p>
        <StatusBadge tone={STATUS_TONES[status] || 'neutral'} className="shrink-0">
          {STATUS_LABELS[status] || status}
        </StatusBadge>
      </div>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
        <CalendarDays className="h-3.5 w-3.5 shrink-0 text-violet-500" aria-hidden="true" />
        <span className="min-w-0">{parts.date} · {parts.minutes} min</span>
      </p>
      {showDetails && (
        <dl id={detailsId} className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs dark:border-slate-800">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">Slot ID</dt>
            <dd className="font-medium text-slate-900 dark:text-slate-100">#{slot.slot_id}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500 dark:text-slate-400">Stored status</dt>
            <dd className="font-medium capitalize text-slate-900 dark:text-slate-100">{slot.status}</dd>
          </div>
          {parts.published && (
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400">Published</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{parts.published}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="mt-auto flex gap-2 pt-2 sm:justify-end">
        {slot.status === 'open' && (
          <Button
            variant="secondary"
            size="xs"
            className="flex-1 sm:min-w-[7.5rem] sm:flex-none"
            aria-label="Cancel slot"
            onClick={() => onCancel(slot.slot_id)}
            disabled={cancelling}
          >
            {cancelling ? 'Cancelling…' : 'Cancel'}
          </Button>
        )}
        <Button
          variant="solid"
          size="xs"
          className="flex-1 sm:min-w-[7.5rem] sm:flex-none"
          aria-expanded={showDetails}
          aria-controls={showDetails ? detailsId : undefined}
          onClick={() => setShowDetails((v) => !v)}
        >
          {showDetails ? 'Hide Details' : 'View Details'}
        </Button>
      </div>
    </li>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

function CreateSlotModal({
  dateValue, timeValue, duration, submitting, error,
  onDateChange, onTimeChange, onDurationChange, onSubmit, onClose,
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(submitting);
  busyRef.current = submitting;

  useEffect(() => {
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // no background scrolling while open
    dialogRef.current?.querySelector('input')?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const nodes = dialogRef.current.querySelectorAll(FOCUSABLE);
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (opener && typeof opener.focus === 'function') opener.focus();
    };
  }, []);

  const handleOverlayClick = (event) => {
    if (event.target === event.currentTarget && !submitting) onClose();
  };

  return (
    <div
      data-testid="create-slot-overlay"
      onMouseDown={handleOverlayClick}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-slot-title"
        aria-describedby="create-slot-subtitle"
        className="relative w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-[#111625]"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white shadow-md shadow-violet-500/30">
            <Plus className="h-5 w-5" />
          </span>
          <div>
            <h2 id="create-slot-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">Create New Slot</h2>
            <p id="create-slot-subtitle" className="text-sm text-slate-500 dark:text-slate-400">Publish your available time for interviews</p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="slot-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3 top-1/2 mt-0.5 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="slot-date"
                type="date"
                value={dateValue}
                onChange={(e) => onDateChange(e.target.value)}
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="slot-time" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Start Time</label>
              <div className="relative">
                <Clock className="pointer-events-none absolute left-3 top-1/2 mt-0.5 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  id="slot-time"
                  type="time"
                  value={timeValue}
                  onChange={(e) => onTimeChange(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="slot-duration" className="block text-sm font-medium text-slate-700 dark:text-slate-300">Duration</label>
              <select
                id="slot-duration"
                value={duration}
                onChange={(e) => onDurationChange(Number(e.target.value))}
                className={inputClass}
              >
                {DURATIONS.map((m) => (
                  <option key={m} value={m}>{m} minutes</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>This slot will be visible to eligible candidates for booking.</p>
          </div>

          {error && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : (<><Send className="h-4 w-4" aria-hidden="true" /> Create Slot</>)}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * On desktop the slots card is exactly as tall as the calendar and the list scrolls inside it.
 * This measures the room available and sizes the list to a whole number of cards, so the
 * resting view never ends with a half-cut card (scroll snapping keeps cards aligned as you scroll).
 * Returns the pixel height to use, or null when it can't/needn't be measured (mobile, tests).
 */
function useWholeCardFit(areaRef, listRef, deps) {
  const [fit, setFit] = useState(null);
  useLayoutEffect(() => {
    const area = areaRef.current;
    const list = listRef.current;
    if (!area || !list) {
      setFit(null);
      return undefined;
    }
    const measure = () => {
      const available = area.clientHeight;
      const cards = list.querySelectorAll('li');
      if (!available || !cards.length || !cards[0].offsetHeight) {
        setFit(null);
        return;
      }
      const top = cards[0].offsetTop;
      let best = null;
      cards.forEach((card) => {
        const bottom = card.offsetTop + card.offsetHeight - top;
        if (bottom <= available) best = bottom;
      });
      setFit(best); // null (first card taller than the area) falls back to plain scrolling
    };
    measure();
    window.addEventListener('resize', measure);
    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(area);
      const ul = list.querySelector('ul');
      if (ul) observer.observe(ul);
    }
    return () => {
      window.removeEventListener('resize', measure);
      if (observer) observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return fit;
}

function SummaryCard({ label, value, icon: Icon, card, iconArea }) {
  return (
    <div className={`flex h-full items-center gap-4 rounded-2xl border p-4 shadow-sm ${card}`}>
      <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconArea}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{label}</p>
        <p className="text-3xl font-extrabold tabular-nums text-slate-900 dark:text-slate-100">{value}</p>
      </div>
    </div>
  );
}

export default function InterviewerSlotsPage() {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [dateValue, setDateValue] = useState('');
  const [timeValue, setTimeValue] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [duration, setDuration] = useState(30);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  // null = "Upcoming Interview Slots" view; a Date = slots for that day only
  const [selectedDate, setSelectedDate] = useState(null);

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
    const startValue = dateValue && timeValue ? `${dateValue}T${timeValue}` : '';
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
      setDateValue('');
      setTimeValue('');
      setModalOpen(false);
      setSelectedDate((current) => (current ? start : null)); // in a date view, jump to the new slot's day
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

  const now = Date.now();
  const counts = useMemo(() => {
    const c = { total: slots.length, available: 0, booked: 0, expired: 0 };
    slots.forEach((slot) => {
      const status = displayStatus(slot, now);
      if (status === 'open') c.available += 1;
      else if (status === 'booked') c.booked += 1;
      else if (status === 'expired') c.expired += 1;
    });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots]);
  const markedKeys = useMemo(() => new Set(slots.map((slot) => toDateKey(new Date(slot.start_time)))), [slots]);
  const selectedKey = selectedDate ? toDateKey(selectedDate) : null;
  const byStart = (x, y) => new Date(x.start_time) - new Date(y.start_time);
  // Upcoming = not cancelled and not yet over (so expired open slots and past bookings drop out).
  const upcomingSlots = slots
    .filter((slot) => slot.status !== 'cancelled' && new Date(slot.end_time).getTime() >= now)
    .sort(byStart);
  const dateSlots = selectedKey
    ? slots.filter((slot) => toDateKey(new Date(slot.start_time)) === selectedKey).sort(byStart)
    : [];
  const visibleSlots = selectedKey ? dateSlots : upcomingSlots;
  const selectedLabel = selectedDate
    ? selectedDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : '';
  const areaRef = useRef(null);
  const listRef = useRef(null);
  const fit = useWholeCardFit(areaRef, listRef, [visibleSlots.length, loading, loadError, selectedKey]);
  const loaded = !loading && !loadError;
  const stat = (n) => (loaded ? n : '–');

  const openModal = () => {
    setFormError('');
    setNotice('');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setFormError('');
    setDateValue('');
    setTimeValue('');
    setDuration(30);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <PageHeader
        icon={CalendarClock}
        title="Interviewer Slots"
        description="Publish times when candidates can book a live interview with you. Times are shown in your local time zone."
        actions={
          <Button onClick={openModal}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Create New Slot
          </Button>
        }
      />

      <p
        className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
        role="note"
      >
        Development limitation: interviewer sign-in is not implemented yet, so this page acts as a fixed demo interviewer.
      </p>

      <section aria-label="Slot summary" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryCard label="Total Slots" value={stat(counts.total)} icon={Layers}
          card="border-violet-100 bg-violet-50 dark:border-violet-500/20 dark:bg-violet-500/10"
          iconArea="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300" />
        <SummaryCard label="Available" value={stat(counts.available)} icon={CheckCircle2}
          card="border-emerald-100 bg-emerald-50 dark:border-emerald-500/20 dark:bg-emerald-500/10"
          iconArea="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300" />
        <SummaryCard label="Booked" value={stat(counts.booked)} icon={Users}
          card="border-violet-100 bg-violet-50 dark:border-violet-500/20 dark:bg-violet-500/10"
          iconArea="bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300" />
        <SummaryCard label="Expired" value={stat(counts.expired)} icon={Hourglass}
          card="border-orange-100 bg-orange-50 dark:border-orange-500/20 dark:bg-orange-500/10"
          iconArea="bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300" />
      </section>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <MonthCalendar selected={selectedDate} onSelect={setSelectedDate} markedKeys={markedKeys} />

        {/* Desktop: this cell takes its height from the calendar only (the card is absolutely
            positioned inside it), so both columns always end at the same line. */}
        <div className="relative lg:min-h-0">
        <Card
          as="section"
          aria-label={selectedKey ? 'Slots for selected date' : 'Upcoming slots'}
          padded={false}
          className="flex flex-col p-4 sm:p-4 lg:absolute lg:inset-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                <Clock className="h-5 w-5 text-violet-600" aria-hidden="true" />
                {selectedKey ? `Available Slots on ${selectedLabel}` : 'Upcoming Interview Slots'}
              </h2>
              {loaded && visibleSlots.length > 0 && (
                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                  {visibleSlots.length} {selectedKey ? (visibleSlots.length === 1 ? 'slot' : 'slots') : 'upcoming'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedKey && (
                <Button variant="ghost" size="sm" onClick={() => setSelectedDate(null)}>
                  Back to upcoming slots
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
              </Button>
            </div>
          </div>

          <div ref={areaRef} className="relative lg:mt-3 lg:min-h-0 lg:flex-1">
          {loading && (
            <div className="mt-4 space-y-3 lg:mt-0" aria-busy="true">
              <p className="text-sm text-slate-500 dark:text-slate-400">Loading your slots…</p>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
              ))}
            </div>
          )}

          {!loading && loadError && (
            <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm lg:mt-0 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {loadError}{' '}
              <button type="button" onClick={load} className="font-semibold underline">Retry</button>
            </div>
          )}

          {!loading && !loadError && visibleSlots.length === 0 && (
            <EmptyState
              className="mt-4 lg:mt-0"
              icon={CalendarDays}
              title={selectedKey ? 'No slots available for this date.' : 'No upcoming slots.'}
              description={slots.length === 0
                ? 'You have not published any slots yet.'
                : selectedKey
                  ? 'Pick another date or create a new slot.'
                  : 'Create a new slot, or pick a past date on the calendar to review older ones.'}
            />
          )}

          {!loading && !loadError && visibleSlots.length > 0 && (
            <div
              ref={listRef}
              role="region"
              aria-label="Slot list"
              tabIndex={0}
              style={fit ? { '--slot-fit': `${fit}px` } : undefined}
              className="relative mt-4 pr-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 lg:absolute lg:inset-x-0 lg:bottom-0 lg:top-0 lg:mt-0 lg:max-h-[var(--slot-fit,100%)] lg:snap-y lg:snap-mandatory lg:overflow-y-auto"
            >
              <ul className="flex flex-col gap-2">
                {visibleSlots.map((slot) => (
                  <SlotCard
                    key={slot.slot_id}
                    slot={slot}
                    status={displayStatus(slot, now)}
                    onCancel={handleCancel}
                    cancelling={cancellingId === slot.slot_id}
                  />
                ))}
              </ul>
            </div>
          )}
          </div>
        </Card>
        </div>
      </div>

      {notice && (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>
      )}
      {formError && !modalOpen && (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{formError}</p>
      )}

      {modalOpen && (
        <CreateSlotModal
          dateValue={dateValue}
          timeValue={timeValue}
          duration={duration}
          submitting={submitting}
          error={formError}
          onDateChange={setDateValue}
          onTimeChange={setTimeValue}
          onDurationChange={setDuration}
          onSubmit={handleCreate}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
