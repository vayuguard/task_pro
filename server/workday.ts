import { getDb } from './db.ts';
import { isPastWorkHours, istDayKey } from './istTime.ts';
import { notifyUser } from './push.ts';

let lastReminderDay: string | null = null;

/**
 * After 6:00 PM IST, do not auto-close attendance or wipe sessions.
 * Remind employees (and admins) whose punch is still missing an exit.
 * Runs at most once per IST day.
 */
export async function enforceWorkdayEndLogout(now: Date = new Date()): Promise<{ ran: boolean; sessions: number }> {
  if (!isPastWorkHours(now)) return { ran: false, sessions: 0 };
  const day = istDayKey(now);
  if (lastReminderDay === day) return { ran: false, sessions: 0 };
  lastReminderDay = day;

  const open = await getDb()
    .collection('attendance_punches')
    .find({ day, exitAt: null, entryAt: { $ne: null } })
    .toArray();

  const admins = await getDb().collection('users').find({ role: 'admin' }).project({ id: 1 }).toArray();

  for (const punch of open) {
    const user = await getDb().collection('users').findOne({ email: String(punch.email).toLowerCase() });
    const name = String(punch.name || punch.email);
    if (user) {
      void notifyUser(String(user.id), {
        title: 'Mark your exit',
        body: 'Attendance is still open after 6:00 PM. Mark exit when you finish. Time after 6:00 PM is overtime only after approval.',
        data: { kind: 'missing_exit', day }
      }).catch(() => {});
    }
    await Promise.all(
      admins.map((admin) =>
        notifyUser(String(admin.id), {
          title: 'Missing exit',
          body: `${name} has not marked exit for ${day}.`,
          data: { kind: 'missing_exit', day }
        }).catch(() => {})
      )
    );
  }

  return { ran: true, sessions: 0 };
}
