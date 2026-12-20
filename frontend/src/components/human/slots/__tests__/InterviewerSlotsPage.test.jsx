import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as slotsApi from '../../../../services/human/slotsApi';
import InterviewerSlotsPage from '../InterviewerSlotsPage';

vi.mock('../../../../services/human/slotsApi');

// "Now" is pinned to Thursday 17 December 2026, 10:00 local time (only Date is faked).
const NOW = new Date(2026, 11, 17, 10, 0, 0);

const slot = (id, status, hours = 1) => ({
  slot_id: id,
  interviewer_id: 1,
  start_time: new Date(Date.now() + hours * 3600e3).toISOString(),
  end_time: new Date(Date.now() + hours * 3600e3 + 1800e3).toISOString(),
  status,
  created_at: new Date().toISOString(),
});

const pad = (n) => String(n).padStart(2, '0');
const localValue = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const futureLocalValue = () => localValue(new Date(Date.now() + 48 * 3600e3));

const dayButton = (key) => document.querySelector(`[data-date="${key}"]`);
const pickDay = (d) => fireEvent.click(dayButton(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`));
const pickDayOf = (hours) => pickDay(new Date(Date.now() + hours * 3600e3));

const openModal = () => fireEvent.click(screen.getByRole('button', { name: /Create New Slot/ }));
const fill = (value, duration) => {
  const [date, time] = value.split('T');
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: date } });
  fireEvent.change(screen.getByLabelText('Start Time'), { target: { value: time } });
  if (duration) fireEvent.change(screen.getByLabelText('Duration'), { target: { value: String(duration) } });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Create Slot' }));
const waitList = () => screen.findByRole('region', { name: 'Slot list' });
const inList = () => within(screen.getByRole('region', { name: 'Slot list' }));
const summary = () => within(screen.getByRole('region', { name: 'Slot summary' }));
const cardText = (label) => summary().getByText(label).parentElement.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  slotsApi.listInterviewerSlots.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe('InterviewerSlotsPage', () => {
  it('shows loading, then the empty states and the development-only note', async () => {
    render(<InterviewerSlotsPage />);
    expect(screen.getByText('Loading your slots…')).toBeTruthy();
    await screen.findByText('No upcoming slots.');
    expect(screen.getByText('You have not published any slots yet.')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toMatch(/Development limitation/);
  });

  it('lists upcoming slots as compact cards: time range, status, date and duration, Cancel only when open', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 1), slot(2, 'booked', 2), slot(3, 'cancelled', 3)]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(inList().getByText('Available')).toBeTruthy();
    expect(inList().getByText('Booked')).toBeTruthy();
    expect(inList().queryByText('Cancelled')).toBeNull(); // cancelled slots are not upcoming

    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    cards.forEach((card) => {
      expect(card.textContent).toMatch(/\d{1,2}:\d{2}.*–.*\d{1,2}:\d{2}/); // start – end
      expect(card.textContent).toMatch(/30 min/);
      expect(within(card).getByRole('button', { name: 'View Details' })).toBeTruthy();
    });
    // open card: Cancel + View Details; booked card: View Details only
    expect(within(cards[0]).getByRole('button', { name: 'Cancel slot' }).textContent).toBe('Cancel');
    expect(within(cards[1]).queryByRole('button', { name: 'Cancel slot' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Cancel slot' })).toHaveLength(1);

    pickDay(new Date(2026, 11, 17)); // the date view lists every status for that day
    expect(inList().getByText('Cancelled')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('uses the status colours: available green, booked blue, cancelled red, expired orange', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([
      slot(1, 'open', 1), slot(2, 'booked', 2), slot(3, 'cancelled', 3), slot(4, 'open', -1.5 - 24 * 2),
    ]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(inList().getByText('Available').getAttribute('data-tone')).toBe('success');
    expect(inList().getByText('Booked').getAttribute('data-tone')).toBe('info');
    pickDayOf(3);
    expect(inList().getByText('Cancelled').getAttribute('data-tone')).toBe('danger');
    pickDayOf(-1.5 - 24 * 2);
    expect(inList().getByText('Expired').getAttribute('data-tone')).toBe('orange');
  });

  it('shows a load error with retry', async () => {
    slotsApi.listInterviewerSlots.mockRejectedValueOnce(new Error('Could not load your slots.'));
    render(<InterviewerSlotsPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Could not load your slots\./);

    slotsApi.listInterviewerSlots.mockResolvedValueOnce([slot(1, 'open')]);
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitList();
  });

  it('validates the form before calling the API', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    openModal();

    submit();
    expect((await screen.findByRole('alert')).textContent).toBe('Choose a start date and time.');

    fill('2001-01-01T10:00');
    submit();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Slot start time must be in the future.'));
    expect(slotsApi.createInterviewerSlot).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('publishes a slot with the chosen duration, keeps local time, closes, refreshes and shows the new day', async () => {
    slotsApi.createInterviewerSlot.mockResolvedValue(slot(9, 'open', 48));
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    openModal();

    const value = futureLocalValue();
    fill(value, 45);
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(9, 'open', 48)]);
    submit();

    await screen.findByText('Slot published.');
    const [startArg, durationArg] = slotsApi.createInterviewerSlot.mock.calls[0];
    expect(startArg).toBeInstanceOf(Date);
    expect(startArg.getTime()).toBe(new Date(value).getTime());
    expect(durationArg).toBe(45);
    expect(screen.queryByRole('dialog')).toBeNull();
    // upcoming view stays active and now includes the refreshed slot
    await waitList();
    expect(screen.getByRole('heading', { name: 'Upcoming Interview Slots' })).toBeTruthy();
    expect(cardText('Total Slots')).toMatch(/1$/);
    expect(cardText('Available')).toMatch(/1$/);
  });

  it('shows the server error when publishing fails and keeps the modal open', async () => {
    slotsApi.createInterviewerSlot.mockRejectedValue(new Error('This slot overlaps one of your existing slots.'));
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    openModal();
    fill(futureLocalValue());
    submit();
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('This slot overlaps one of your existing slots.'),
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('cancels an open slot and refreshes', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValueOnce([slot(5, 'open')]);
    slotsApi.cancelInterviewerSlot.mockResolvedValue({ status: 'cancelled' });
    render(<InterviewerSlotsPage />);
    const cancel = await screen.findByRole('button', { name: 'Cancel slot' });

    slotsApi.listInterviewerSlots.mockResolvedValue([slot(5, 'cancelled')]);
    fireEvent.click(cancel);
    await screen.findByText('Slot cancelled.');
    expect(slotsApi.cancelInterviewerSlot).toHaveBeenCalledWith(5);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel slot' })).toBeNull());
    // the cancelled slot leaves the upcoming list and the summary counts follow
    expect(screen.getByText('No upcoming slots.')).toBeTruthy();
    expect(cardText('Total Slots')).toMatch(/1$/);
    expect(cardText('Available')).toMatch(/0$/);
  });

  it('shows the server error on the page when cancelling fails', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(5, 'open')]);
    slotsApi.cancelInterviewerSlot.mockRejectedValue(new Error('A booked slot cannot be cancelled here.'));
    render(<InterviewerSlotsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel slot' }));
    expect((await screen.findByRole('alert')).textContent).toBe('A booked slot cannot be cancelled here.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('summary cards', () => {
  it('count total, available, booked and expired from the loaded slots only', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([
      slot(1, 'open', 1),
      slot(2, 'open', 26),
      slot(3, 'booked', 2),
      slot(4, 'cancelled', 3),
      slot(5, 'open', -48), // open but already over -> expired
    ]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(cardText('Total Slots')).toMatch(/5$/);
    expect(cardText('Available')).toMatch(/2$/);
    expect(cardText('Booked')).toMatch(/1$/);
    expect(cardText('Expired')).toMatch(/1$/);
  });

  it('show placeholders until loaded, then real zeros', async () => {
    render(<InterviewerSlotsPage />);
    expect(cardText('Total Slots')).toMatch(/–$/);
    await screen.findByText('No upcoming slots.');
    ['Total Slots', 'Available', 'Booked', 'Expired'].forEach((label) => expect(cardText(label)).toMatch(/0$/));
  });
});

describe('calendar and selected-date slots', () => {
  it('starts in the upcoming view with no date selected', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    expect(screen.getByRole('heading', { name: 'Upcoming Interview Slots' })).toBeTruthy();
    expect(document.querySelector('[data-date][aria-pressed="true"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to upcoming slots' })).toBeNull();
  });

  it('shows only slots for the chosen date, sorted by time, and can return to upcoming', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([
      slot(1, 'open', 1), // Dec 17
      slot(3, 'cancelled', 26), // Dec 18 12:00 (listed first on purpose)
      slot(2, 'booked', 24), // Dec 18 10:00
    ]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(inList().getByText('Booked')).toBeTruthy();

    pickDay(new Date(2026, 11, 18));
    expect(screen.getByRole('heading', { name: 'Available Slots on December 18, 2026' })).toBeTruthy();
    expect(inList().queryByText('Available')).toBeNull();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toMatch(/Booked/);
    expect(items[1].textContent).toMatch(/Cancelled/);

    pickDay(new Date(2026, 11, 20));
    expect(screen.getByText('No slots available for this date.')).toBeTruthy();
    expect(screen.queryByRole('listitem')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Back to upcoming slots' }));
    expect(screen.getByRole('heading', { name: 'Upcoming Interview Slots' })).toBeTruthy();
    expect(inList().getByText('Available')).toBeTruthy();
    expect(inList().getByText('Booked')).toBeTruthy();
    expect(document.querySelector('[data-date][aria-pressed="true"]')).toBeNull();
  });

  it('marks only dates that really have slots', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 1), slot(2, 'open', 24)]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(screen.getAllByTestId('slot-dot')).toHaveLength(2);
    expect(dayButton('2026-12-17').getAttribute('aria-label')).toMatch(/has slots/);
    expect(dayButton('2026-12-18').getAttribute('aria-label')).toMatch(/has slots/);
    expect(dayButton('2026-12-19').getAttribute('aria-label')).not.toMatch(/has slots/);
  });

  it('moves between months without changing the view, then selects a date in the new month', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByText('January 2027')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Upcoming Interview Slots' })).toBeTruthy();
    pickDay(new Date(2027, 0, 5));
    expect(screen.getByRole('heading', { name: 'Available Slots on January 5, 2027' })).toBeTruthy();
  });
});

describe('upcoming slots view', () => {
  const HOURS = [100, 2, 50, 26, 120, 8, 74]; // 7 slots on 6 different days, deliberately unsorted
  const sevenSlots = () => HOURS.map((h, i) => slot(i + 1, i % 3 === 1 ? 'booked' : 'open', h));
  const ids = () => screen.getAllByRole('listitem').map((li) => Number(li.dataset.slotId));
  const dateText = (h) =>
    new Date(Date.now() + h * 3600e3).toLocaleDateString(undefined, {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    });

  it('lists all upcoming slots chronologically, the first five on top, in a scrollable single column', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue(sevenSlots());
    render(<InterviewerSlotsPage />);
    await waitList();

    const expected = HOURS.map((h, i) => ({ h, id: i + 1 })).sort((a, b) => a.h - b.h).map((x) => x.id);
    expect(ids()).toEqual(expected); // chronological; the first five are the earliest five
    expect(ids().slice(0, 5)).toEqual(expected.slice(0, 5));
    expect(new Set(ids()).size).toBe(7); // no duplicates
    expect(cardText('Total Slots')).toMatch(/7$/);
    expect(screen.getByText('7 upcoming')).toBeTruthy();

    const region = screen.getByRole('region', { name: 'Slot list' });
    expect(region.className).toMatch(/overflow-y-auto/); // the list scrolls inside the panel
    expect(region.querySelector('ul').className).toMatch(/flex-col/); // one card per row
  });

  it('shows the real date on every card so different days can be told apart', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue(sevenSlots());
    render(<InterviewerSlotsPage />);
    await waitList();
    const items = screen.getAllByRole('listitem');
    const sortedHours = [...HOURS].sort((a, b) => a - b);
    sortedHours.forEach((h, i) => expect(items[i].textContent).toContain(dateText(h)));
  });

  it('shows all of them when fewer than five exist', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 5), slot(2, 'open', 30), slot(3, 'booked', 55)]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('3 upcoming')).toBeTruthy();
  });

  it('leaves out cancelled slots, expired open slots and finished bookings from the upcoming list', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([
      slot(1, 'open', 3),
      slot(2, 'cancelled', 4),
      slot(3, 'open', -30), // expired
      slot(4, 'booked', -26), // already happened
    ]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(ids()).toEqual([1]);
    expect(cardText('Total Slots')).toMatch(/4$/); // still counted in the summary
    expect(cardText('Expired')).toMatch(/1$/);

    pickDayOf(-30); // older slots stay reachable from the calendar
    expect(inList().getByText('Expired')).toBeTruthy();
  });

  it('refreshes from the API and shows the new data without duplicates', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 3)]);
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(ids()).toEqual([1]);

    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 3), slot(2, 'open', 30)]);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(ids()).toEqual([1, 2]));
    expect(slotsApi.listInterviewerSlots).toHaveBeenCalledTimes(2);
    expect(cardText('Total Slots')).toMatch(/2$/);
  });

  it('cancelling updates the list and the summary counts', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 3), slot(2, 'open', 30)]);
    slotsApi.cancelInterviewerSlot.mockResolvedValue({ status: 'cancelled' });
    render(<InterviewerSlotsPage />);
    await waitList();
    expect(cardText('Available')).toMatch(/2$/);

    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'cancelled', 3), slot(2, 'open', 30)]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel slot' })[0]);
    await screen.findByText('Slot cancelled.');
    await waitFor(() => expect(ids()).toEqual([2]));
    expect(slotsApi.cancelInterviewerSlot).toHaveBeenCalledWith(1);
    expect(cardText('Available')).toMatch(/1$/);
    expect(cardText('Total Slots')).toMatch(/2$/);
  });

  it('View Details reveals only real slot fields and shows no purpose', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(7, 'open', 3)]);
    render(<InterviewerSlotsPage />);
    await waitList();
    const toggle = screen.getByRole('button', { name: 'View Details' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Hide Details' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('#7')).toBeTruthy();
    expect(screen.getByText('Stored status')).toBeTruthy();
    expect(screen.getByText('Published')).toBeTruthy();
    expect(screen.queryByText(/Practice|Actual|Purpose/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Hide Details' }));
    expect(screen.queryByText('Stored status')).toBeNull();
  });

  it('stacks full-width cards one below another, never side by side', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue(sevenSlots());
    render(<InterviewerSlotsPage />);
    await waitList();
    const list = screen.getByRole('list');
    expect(list.className).toMatch(/flex-col/);
    expect(list.className).not.toMatch(/grid/); // no multi-column grid at any breakpoint
    expect(screen.getAllByRole('listitem').length).toBe(7);

    const card = screen.getAllByRole('button', { name: 'Cancel slot' })[0].closest('li'); // an open slot
    expect(card.className).toMatch(/bg-white/);
    expect(card.className).toMatch(/rounded-xl/);
    expect(card.className).toMatch(/shadow-sm/);
    expect(card.className).toMatch(/snap-start/); // cards align when scrolling
    // Cancel: white with a subtle purple border; View Details: solid purple
    const cancel = within(card).getByRole('button', { name: 'Cancel slot' });
    const details = within(card).getByRole('button', { name: 'View Details' });
    expect(cancel.className).toMatch(/bg-white/);
    expect(cancel.className).toMatch(/border-violet-200/);
    expect(details.className).toMatch(/bg-violet-600/);
    expect(details.className).toMatch(/text-white/);
  });

  it('keeps the slots card the height of the calendar and scrolls only the list', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue(sevenSlots());
    render(<InterviewerSlotsPage />);
    await waitList();
    const panel = screen.getByRole('region', { name: 'Upcoming slots' });
    // desktop: taken out of flow inside the calendar-height grid cell, so it can't make the row taller
    expect(panel.className).toMatch(/lg:absolute/);
    expect(panel.className).toMatch(/lg:inset-0/);
    expect(panel.className).toMatch(/flex-col/);
    // the heading and Refresh stay outside the scrolling list
    const list = screen.getByRole('region', { name: 'Slot list' });
    expect(list.className).toMatch(/lg:overflow-y-auto/);
    expect(list.contains(screen.getByRole('heading', { name: 'Upcoming Interview Slots' }))).toBe(false);
    expect(list.contains(screen.getByRole('button', { name: 'Refresh' }))).toBe(false);
    // mobile has no height cap, so the section expands naturally
    expect(list.className).not.toMatch(/(^|\s)max-h-/);
    expect(list.className).not.toMatch(/(^|\s)overflow-y-auto/);
  });

  it('puts the clock icon heading and the Refresh button in one header row', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open', 3)]);
    render(<InterviewerSlotsPage />);
    await waitList();
    const heading = screen.getByRole('heading', { name: 'Upcoming Interview Slots' });
    expect(heading.querySelector('svg')).not.toBeNull();
    const header = heading.closest('div').parentElement;
    expect(within(header).getByRole('button', { name: 'Refresh' })).toBeTruthy();
    expect(header.className).toMatch(/justify-between/);
    expect(header.className).toMatch(/items-center/);
  });

  it('keeps the loading and error states in the right panel', async () => {
    slotsApi.listInterviewerSlots.mockRejectedValueOnce(new Error('Could not load your slots.'));
    render(<InterviewerSlotsPage />);
    expect(screen.getByText('Loading your slots…')).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load your slots\./);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });
});

describe('Create New Slot modal', () => {
  it('is hidden initially and opens as an accessible dialog from the header button', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    expect(screen.queryByRole('dialog')).toBeNull();

    openModal();
    const dialog = screen.getByRole('dialog', { name: 'Create New Slot' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(within(dialog).getByText('Publish your available time for interviews')).toBeTruthy();
    expect(within(dialog).getByText('This slot will be visible to eligible candidates for booking.')).toBeTruthy();
    expect(within(dialog).getByLabelText('Date')).toBeTruthy();
    expect(within(dialog).getByLabelText('Start Time')).toBeTruthy();
    expect(within(dialog).getByLabelText('Duration').value).toBe('30');
    expect(within(dialog).getAllByRole('option').map((o) => o.value)).toEqual(['15', '30', '45', '60', '90']);
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Date'));
  });

  it('locks background scrolling while open and restores it on close', async () => {
    document.body.style.overflow = 'auto';
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    openModal();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.body.style.overflow).toBe('auto');
  });

  it('closes with Cancel, the X button, Escape and an overlay click, without publishing', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');

    openModal();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    openModal();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    openModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    openModal();
    fireEvent.mouseDown(screen.getByTestId('create-slot-overlay'));
    expect(screen.queryByRole('dialog')).toBeNull();

    expect(slotsApi.createInterviewerSlot).not.toHaveBeenCalled();
  });

  it('does not close when clicking inside the dialog', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    openModal();
    fireEvent.mouseDown(screen.getByRole('dialog'));
    fireEvent.click(screen.getByRole('dialog'));
    fireEvent.mouseDown(screen.getByText('Create New Slot', { selector: 'h2' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('clears the form and any error when reopened after closing', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('No upcoming slots.');
    openModal();
    submit();
    await screen.findByRole('alert');
    fill(futureLocalValue(), 60);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    openModal();
    expect(screen.getByLabelText('Date').value).toBe('');
    expect(screen.getByLabelText('Start Time').value).toBe('');
    expect(screen.getByLabelText('Duration').value).toBe('30');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
