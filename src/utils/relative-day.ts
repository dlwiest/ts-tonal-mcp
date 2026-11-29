const MS_PER_DAY = 24 * 60 * 60 * 1000;

function calendarDayNumber(date: Date, timeZone: string | undefined): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day')) / MS_PER_DAY;
}

/**
 * "Today", "Yesterday", or "N days ago", counted in calendar days in the activity's own
 * time zone rather than elapsed 24-hour periods: a Friday-afternoon workout is "3 days
 * ago" on Monday morning, and last night's is "Yesterday". An unknown zone falls back
 * to the server's.
 */
export function relativeDayLabel(timestamp: string, timeZone?: string, now = new Date()): string {
  let zone = timeZone || undefined;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
  } catch {
    zone = undefined;
  }

  const days = Math.max(0, calendarDayNumber(now, zone) - calendarDayNumber(new Date(timestamp), zone));
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}
