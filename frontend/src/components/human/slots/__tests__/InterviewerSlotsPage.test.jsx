import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as slotsApi from '../../../../services/human/slotsApi';
import InterviewerSlotsPage from '../InterviewerSlotsPage';

vi.mock('../../../../services/human/slotsApi');

const slot = (id, status, hours = 24) => ({
  slot_id: id,
  interviewer_id: 1,
  start_time: new Date(Date.now() + hours * 3600e3).toISOString(),
  end_time: new Date(Date.now() + hours * 3600e3 + 1800e3).toISOString(),
  status,
  created_at: new Date().toISOString(),
});

const futureLocalValue = () => {
  const d = new Date(Date.now() + 48 * 3600e3);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

beforeEach(() => {
  slotsApi.listInterviewerSlots.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('InterviewerSlotsPage', () => {
  it('shows loading then the empty state and the development-only note', async () => {
    render(<InterviewerSlotsPage />);
    expect(screen.getByText('Loading your slots…')).toBeTruthy();
    await screen.findByText('You have not published any slots yet.');
    expect(screen.getByRole('note').textContent).toMatch(/Development limitation/);
  });

  it('lists slots with status badges and a cancel button only for open slots', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(1, 'open'), slot(2, 'booked', 30), slot(3, 'cancelled', 40)]);
    render(<InterviewerSlotsPage />);
    await screen.findByText('open');
    expect(screen.getByText('booked')).toBeTruthy();
    expect(screen.getByText('cancelled')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Cancel slot' })).toHaveLength(1);
  });

  it('shows a load error with retry', async () => {
    slotsApi.listInterviewerSlots.mockRejectedValueOnce(new Error('Could not load your slots.'));
    render(<InterviewerSlotsPage />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Could not load your slots\./);

    slotsApi.listInterviewerSlots.mockResolvedValueOnce([slot(1, 'open')]);
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await screen.findByText('open');
  });

  it('validates the form before calling the API', async () => {
    render(<InterviewerSlotsPage />);
    await screen.findByText('You have not published any slots yet.');

    fireEvent.click(screen.getByRole('button', { name: 'Publish slot' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Choose a start date and time.');

    fireEvent.change(screen.getByLabelText(/Start date and time/), { target: { value: '2001-01-01T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish slot' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Slot start time must be in the future.'));
    expect(slotsApi.createInterviewerSlot).not.toHaveBeenCalled();
  });

  it('publishes a slot with the chosen duration and reloads the list', async () => {
    slotsApi.createInterviewerSlot.mockResolvedValue(slot(9, 'open'));
    render(<InterviewerSlotsPage />);
    await screen.findByText('You have not published any slots yet.');

    fireEvent.change(screen.getByLabelText(/Start date and time/), { target: { value: futureLocalValue() } });
    fireEvent.change(screen.getByLabelText(/Duration/), { target: { value: '45' } });
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(9, 'open')]);
    fireEvent.click(screen.getByRole('button', { name: 'Publish slot' }));

    await screen.findByText('Slot published.');
    const [startArg, durationArg] = slotsApi.createInterviewerSlot.mock.calls[0];
    expect(startArg).toBeInstanceOf(Date);
    expect(durationArg).toBe(45);
    await screen.findByText('open');
  });

  it('shows the server error when publishing fails (overlap)', async () => {
    slotsApi.createInterviewerSlot.mockRejectedValue(new Error('This slot overlaps one of your existing slots.'));
    render(<InterviewerSlotsPage />);
    await screen.findByText('You have not published any slots yet.');
    fireEvent.change(screen.getByLabelText(/Start date and time/), { target: { value: futureLocalValue() } });
    fireEvent.click(screen.getByRole('button', { name: 'Publish slot' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('This slot overlaps one of your existing slots.'),
    );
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
  });

  it('shows the server error when cancelling fails', async () => {
    slotsApi.listInterviewerSlots.mockResolvedValue([slot(5, 'open')]);
    slotsApi.cancelInterviewerSlot.mockRejectedValue(new Error('A booked slot cannot be cancelled here.'));
    render(<InterviewerSlotsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel slot' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe('A booked slot cannot be cancelled here.'),
    );
  });
});
