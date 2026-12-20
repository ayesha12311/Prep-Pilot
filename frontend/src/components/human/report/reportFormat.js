// Small display helpers shared by HumanReportPage and HumanInterviewCard.

export function formatPurpose(purpose) {
  if (!purpose) return null;
  const normalized = String(purpose).toLowerCase();
  if (normalized === 'practice') return 'Practice';
  if (normalized === 'actual') return 'Actual';
  return purpose;
}

/** Local, human-readable time. Backend datetimes without a zone are UTC. */
export function localTime(value) {
  if (!value) return null;
  const date = new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}
