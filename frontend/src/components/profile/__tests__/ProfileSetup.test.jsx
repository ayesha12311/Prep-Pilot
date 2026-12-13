import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { api } from '../../../services/api';
import ProfileSetup from '../ProfileSetup';

const user = { id: 42, full_name: 'Test Candidate', email: 'candidate@example.com' };
const key = 'preppilot_candidate_profile';

beforeEach(() => {
  vi.spyOn(api, 'getProfile').mockRejectedValue({ status: 404 });
  vi.spyOn(api, 'setupProfile').mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

it('discards sample data with either Cancel and keeps account details on remount', async () => {
  const stale = JSON.stringify({ fullName: 'Alex Morgan', email: 'alex.morgan@university.edu' });
  localStorage.setItem(key, stale);
  for (const index of [0, 1]) {
    const { unmount } = render(<ProfileSetup user={user} sessionId={7} />);
    await screen.findByDisplayValue(user.full_name);
    const cancel = screen.getAllByRole('button', { name: 'Cancel' })[index];
    expect(cancel.type).toBe('button');
    fireEvent.click(screen.getByText('Load Sample Profile'));
    expect(screen.getByDisplayValue('Alex Morgan')).toBeTruthy();
    fireEvent.click(cancel);
    fireEvent.click(cancel);
    expect(screen.getByDisplayValue(user.full_name)).toBeTruthy();
    expect(screen.getByDisplayValue(user.email)).toBeTruthy();
    expect(screen.getByRole('combobox').value).toBe('');
    unmount();
  }
  expect(localStorage.getItem(key)).toBe(stale);
  expect(localStorage.getItem(key + ':42')).toBeNull();
  expect(api.setupProfile).not.toHaveBeenCalled();
});

it('restores account-specific fields and the current server profile after edits', async () => {
  localStorage.setItem(key + ':42', JSON.stringify({ phone: '12345' }));
  localStorage.setItem(key + ':43', JSON.stringify({ phone: '98765' }));
  api.getProfile.mockResolvedValue({ target_role: 'Backend Engineer', job_description: 'Saved JD' });
  render(<ProfileSetup user={user} sessionId={7} />);
  const phone = await screen.findByDisplayValue('12345');
  expect(api.getProfile).toHaveBeenCalledWith(7);
  fireEvent.change(phone, { target: { value: '55555' } });
  fireEvent.change(screen.getByDisplayValue('Saved JD'), { target: { value: 'Draft' } });
  fireEvent.click(screen.getAllByText('Cancel')[1]);
  expect(phone.value).toBe('12345');
  expect(screen.getByDisplayValue('Saved JD')).toBeTruthy();
  expect(screen.getByRole('combobox').value).toBe('Backend Engineer');
});
