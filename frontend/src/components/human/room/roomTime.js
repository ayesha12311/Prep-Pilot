// The room service serializes UTC without a timezone suffix.
export function utcMillis(value) {
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z');
}

export function formatIST(value) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(utcMillis(value)) + ' IST';
}

export function secondsUntil(opening, now, serverOffset) {
  return Math.max(0, Math.ceil((utcMillis(opening) - (now + serverOffset)) / 1000));
}

export function countdown(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}
