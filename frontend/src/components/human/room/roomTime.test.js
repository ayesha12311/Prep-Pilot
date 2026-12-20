import { expect, it } from 'vitest';
import { countdown, formatIST, secondsUntil, utcMillis } from './roomTime';

it('reads naive times as UTC and preserves explicit offsets', () => {
  expect(utcMillis('2030-01-02T00:00:00.123456')).toBe(Date.UTC(2030, 0, 2, 0, 0, 0, 123));
  expect(utcMillis('2030-01-02T05:30:00+05:30')).toBe(utcMillis('2030-01-02T00:00:00Z'));
});

it('formats the correct date after IST midnight', () => {
  expect(formatIST('2030-01-01T20:45:00')).toMatch(/2 Jan 2030.*2:15\s*am IST/i);
});

it('uses the server clock and only opens at zero', () => {
  const opening = '2030-01-02T00:00:00';
  const client = utcMillis(opening) + 60000;
  expect(secondsUntil(opening, client, -60001)).toBe(1);
  expect(secondsUntil(opening, client, -60000)).toBe(0);
  expect(secondsUntil(opening, client, 12000)).toBe(0);
});

it('keeps total hours and pads minutes and seconds', () => {
  expect(countdown(90065)).toBe('25:01:05');
  expect(countdown(0)).toBe('00:00:00');
});
