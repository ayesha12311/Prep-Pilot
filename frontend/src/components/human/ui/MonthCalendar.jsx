import React, { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ROWS = 6; // fixed 6 weeks so the card never changes height between months

const pad = (n) => String(n).padStart(2, '0');

/** Local-calendar key (YYYY-MM-DD) for a Date. */
export const toDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const fullLabel = (d) =>
  d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** The 42 local dates shown for a month, starting on the Sunday on/before the 1st. */
export function monthGrid(year, month) {
  const offset = new Date(year, month, 1).getDay();
  return Array.from({ length: ROWS * 7 }, (_, i) => new Date(year, month, 1 - offset + i));
}

/**
 * Minimalist month date-picker. Presentational: the parent owns the selected date.
 *  - selected: Date, or null when no date is chosen (the month then follows today)
 *  - onSelect(date)
 *  - markedKeys: iterable of YYYY-MM-DD keys that should show a small indicator dot
 */
export default function MonthCalendar({ selected, onSelect, markedKeys = [], className = '' }) {
  const [view, setView] = useState(() => {
    const base = selected || new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const marked = markedKeys instanceof Set ? markedKeys : new Set(markedKeys);
  const selectedKey = selected ? toDateKey(selected) : null;
  const todayKey = toDateKey(new Date());

  // Follow the selection when it moves to another month (e.g. clicking a muted date).
  useEffect(() => {
    if (selected) setView({ year: selected.getFullYear(), month: selected.getMonth() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const shift = (delta) =>
    setView(({ year, month }) => {
      const next = new Date(year, month + delta, 1); // rolls Dec->Jan / Jan->Dec correctly
      return { year: next.getFullYear(), month: next.getMonth() };
    });

  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const navButton =
    'flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <section
      aria-label="Select Date"
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111625] ${className}`}
    >
      <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
        <CalendarDays className="h-4 w-4 text-violet-600" aria-hidden="true" />
        Select Date
      </h2>

      <div className="mt-4 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className={navButton}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <p aria-live="polite" className="text-sm font-bold text-slate-900 dark:text-slate-100">{monthLabel}</p>
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className={navButton}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-xs font-semibold text-slate-400 dark:text-slate-500">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1">{day}</div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-y-1">
        {monthGrid(view.year, view.month).map((date) => {
          const key = toDateKey(date);
          const inMonth = date.getMonth() === view.month;
          const isSelected = key === selectedKey;
          const isToday = key === todayKey;
          const hasSlots = marked.has(key);

          let tone;
          if (isSelected) tone = 'bg-violet-600 font-bold text-white shadow-md shadow-violet-500/30';
          else if (isToday) tone = 'bg-violet-50 font-semibold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30';
          else if (inMonth) tone = 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800';
          else tone = 'text-slate-300 hover:bg-slate-50 dark:text-slate-600 dark:hover:bg-slate-800/60';

          return (
            <button
              key={key}
              type="button"
              data-date={key}
              onClick={() => onSelect(date)}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={`${fullLabel(date)}${hasSlots ? ', has slots' : ''}`}
              className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-full text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${tone}`}
            >
              {date.getDate()}
              {hasSlots && (
                <span
                  aria-hidden="true"
                  data-testid="slot-dot"
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${isSelected ? 'bg-white' : 'bg-violet-500'}`}
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
