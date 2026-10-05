/** Lightweight IST time helpers for server-side auth checks. */

const TZ = 'Asia/Kolkata';

export function getIstHour(date: Date = new Date()): { hour: number; minute: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  return {
    hour: Number(get('hour') === '24' ? '0' : get('hour')),
    minute: Number(get('minute')),
    weekday: weekdays[get('weekday')] ?? 0
  };
}

function istMinutes(date: Date = new Date()): number {
  const { hour, minute } = getIstHour(date);
  return hour * 60 + minute;
}

export function isSundayIst(date: Date = new Date()): boolean {
  return getIstHour(date).weekday === 0;
}

/** Calendar day key in IST, e.g. 2026-10-05 */
export function istDayKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

/**
 * Start/end of the given IST calendar day as UTC Date bounds (for Mongo queries).
 * Uses noon UTC ± offsets via format — approximate via known IST offset + day string.
 */
export function istDayBounds(date: Date = new Date()): { start: Date; end: Date; day: string } {
  const day = istDayKey(date);
  // IST = UTC+5:30 → day starts at 18:30 previous UTC calendar day
  const [y, m, d] = day.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - (5 * 60 + 30) * 60_000);
  const end = new Date(start.getTime() + 24 * 60 * 60_000 - 1);
  return { start, end, day };
}

/**
 * Employee login window (IST): after 8:00 AM and before 6:00 PM, any day including Sunday
 * unless you want Sunday off — user asked 8AM–6PM only, so Sunday is allowed if in window.
 */
export function isEmployeeLoginAllowed(date: Date = new Date()): boolean {
  const mins = istMinutes(date);
  return mins >= 8 * 60 && mins < 18 * 60;
}

/** True when outside the 8:00–18:00 IST login window. */
export function isPastLoginWindow(date: Date = new Date()): boolean {
  return !isEmployeeLoginAllowed(date);
}

export function employeeLoginBlockedMessage(date: Date = new Date()): string {
  const mins = istMinutes(date);
  if (mins < 8 * 60) {
    return 'Login opens at 8:00 AM IST. Please try again then.';
  }
  return 'Login closed after 6:00 PM IST. You can sign in again tomorrow after 8:00 AM.';
}

/** True if IST time is at or after 6 PM (session auto-logout). */
export function isPastWorkHours(date: Date = new Date()): boolean {
  return istMinutes(date) >= 18 * 60;
}
