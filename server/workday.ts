import { getDb } from './db.ts';
import { destroyAllSessions } from './auth/session.ts';
import { isPastWorkHours, istDayBounds } from './istTime.ts';

let lastForcedLogoutDay: string | null = null;

/**
 * At/after 6:00 PM IST: close open login_log rows for today and wipe every session
 * so users are signed out on website + mobile.
 * Runs at most once per IST day.
 */
export async function enforceWorkdayEndLogout(now: Date = new Date()): Promise<{ ran: boolean; sessions: number }> {
  if (!isPastWorkHours(now)) return { ran: false, sessions: 0 };
  const { start, end, day } = istDayBounds(now);
  if (lastForcedLogoutDay === day) return { ran: false, sessions: 0 };

  const exitAt = now;
  await getDb()
    .collection('login_log')
    .updateMany(
      {
        exitAt: null,
        $or: [{ enterAt: { $gte: start, $lte: end } }, { loginAt: { $gte: start, $lte: end } }]
      },
      { $set: { exitAt, exitIp: 'auto-6pm', exitLocation: { label: 'Auto logout 6:00 PM IST', source: 'workday-end' } } }
    );

  const sessions = await destroyAllSessions();
  lastForcedLogoutDay = day;
  return { ran: true, sessions };
}
