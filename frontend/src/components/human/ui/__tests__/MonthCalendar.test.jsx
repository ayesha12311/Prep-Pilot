import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import MonthCalendar, { monthGrid, toDateKey } from '../MonthCalendar';

// Today is pinned to Thursday 17 December 2026.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 17, 10, 0, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Harness({ initial = new Date(2026, 11, 17), marked = [], onSelect }) {
  const [selected, setSelected] = useState(initial);
  return (
    <MonthCalendar
      selected={selected}
      markedKeys={marked}
      onSelect={(d) => {
        setSelected(d);
        onSelect?.(d);
      }}
    />
  );
}

const cells = () => Array.from(document.querySelectorAll('[data-date]'));
const cell = (key) => document.querySelector(`[data-date="${key}"]`);
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
const prev = () => fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));

describe('MonthCalendar layout', () => {
  it('shows the heading, month label and seven weekday columns', () => {
    render(<Harness />);
    expect(screen.getByRole('heading', { name: 'Select Date' })).toBeTruthy();
    expect(screen.getByText('December 2026')).toBeTruthy();
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d) => expect(screen.getByText(d)).toBeTruthy());
  });

  it('aligns dates under the right weekday (December 2026 starts on a Tuesday)', () => {
    render(<Harness />);
    const all = cells();
    expect(all).toHaveLength(42);
    expect(all[0].dataset.date).toBe('2026-11-29'); // Sunday before the 1st
    expect(all[2].dataset.date).toBe('2026-12-01'); // Tuesday column
    expect(all[2].textContent).toBe('1');
    all.forEach((c, i) => {
      expect(new Date(c.dataset.date + 'T12:00:00').getDay()).toBe(i % 7);
    });
  });

  it('aligns other months too (January 2027 starts on a Friday, February 2028 on a Tuesday)', () => {
    expect(monthGrid(2027, 0)[5].getDate()).toBe(1);
    expect(monthGrid(2027, 0)[5].getMonth()).toBe(0);
    expect(monthGrid(2028, 1)[2].getDate()).toBe(1);
    expect(monthGrid(2028, 1).some((d) => d.getMonth() === 1 && d.getDate() === 29)).toBe(true); // leap day
  });

  it('includes muted previous- and next-month dates', () => {
    render(<Harness />);
    expect(cell('2026-11-30').className).toMatch(/text-slate-300/);
    expect(cell('2027-01-02').className).toMatch(/text-slate-300/);
    expect(cell('2026-12-10').className).toMatch(/text-slate-800/);
  });
});

describe('MonthCalendar navigation', () => {
  it('moves to the next and previous month', () => {
    render(<Harness />);
    next();
    expect(screen.getByText('January 2027')).toBeTruthy();
    prev();
    prev();
    expect(screen.getByText('November 2026')).toBeTruthy();
  });

  it('rolls December to January and January back to December', () => {
    render(<Harness />);
    next();
    expect(screen.getByText('January 2027')).toBeTruthy();
    expect(cell('2027-01-01')).toBeTruthy();
    prev();
    expect(screen.getByText('December 2026')).toBeTruthy();
  });

  it('rolls January to December of the previous year', () => {
    render(<Harness initial={new Date(2027, 0, 15)} />);
    expect(screen.getByText('January 2027')).toBeTruthy();
    prev();
    expect(screen.getByText('December 2026')).toBeTruthy();
  });
});

describe('MonthCalendar selection', () => {
  it('marks the selected date and calls onSelect with the chosen date', () => {
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    expect(cell('2026-12-17').getAttribute('aria-pressed')).toBe('true');
    expect(cell('2026-12-17').className).toMatch(/bg-violet-600/);
    expect(cell('2026-12-17').className).toMatch(/text-white/);

    fireEvent.click(cell('2026-12-24'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(toDateKey(onSelect.mock.calls[0][0])).toBe('2026-12-24');
    expect(cell('2026-12-24').getAttribute('aria-pressed')).toBe('true');
    expect(cell('2026-12-17').getAttribute('aria-pressed')).toBe('false');
  });

  it('gives each date a full accessible name', () => {
    render(<Harness />);
    expect(cell('2026-12-17').getAttribute('aria-label')).toBe('Thursday, December 17, 2026');
  });

  it('highlights today subtly only when it is not selected', () => {
    render(<Harness initial={new Date(2026, 11, 1)} />);
    expect(cell('2026-12-17').getAttribute('aria-current')).toBe('date');
    expect(cell('2026-12-17').className).toMatch(/ring-violet-200/);
    expect(cell('2026-12-17').className).not.toMatch(/bg-violet-600/);
    expect(cell('2026-12-01').getAttribute('aria-current')).toBeNull();
  });

  it('switches to the other month when a muted date is picked', () => {
    render(<Harness />);
    fireEvent.click(cell('2027-01-02'));
    expect(screen.getByText('January 2027')).toBeTruthy();
    expect(cell('2027-01-02').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('MonthCalendar slot indicators', () => {
  it('shows a dot only for supplied dates, and none by default', () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryAllByTestId('slot-dot')).toHaveLength(0);
    unmount();

    render(<Harness marked={['2026-12-18', '2026-12-30']} />);
    expect(screen.getAllByTestId('slot-dot')).toHaveLength(2);
    expect(cell('2026-12-18').getAttribute('aria-label')).toMatch(/has slots/);
    expect(cell('2026-12-19').getAttribute('aria-label')).not.toMatch(/has slots/);
  });
});

describe('MonthCalendar without a selected date', () => {
  it('follows today, marks nothing as selected, and still navigates and selects', () => {
    const onSelect = vi.fn();
    render(<MonthCalendar selected={null} onSelect={onSelect} />);
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(document.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(cell('2026-12-17').getAttribute('aria-current')).toBe('date');

    next();
    expect(screen.getByText('January 2027')).toBeTruthy();
    fireEvent.click(cell('2027-01-05'));
    expect(toDateKey(onSelect.mock.calls[0][0])).toBe('2027-01-05');
  });
});
