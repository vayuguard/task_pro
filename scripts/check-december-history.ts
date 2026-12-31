/**
 * Confirm December 2026 historical attendance still loads through the shared calculator.
 * Run: npx tsx scripts/check-december-history.ts
 */
import dotenv from 'dotenv';
import { connectDb, closeDb, getDb } from '../server/db.ts';
import { computeEmployeeMonth, isValidMonth, type LeaveRequestDoc, type PunchDay } from '../server/attendanceCalc.ts';
import { istDayKey } from '../server/istTime.ts';
import { getPayPolicy } from '../server/payPolicy.ts';

dotenv.config();

async function main() {
  await connectDb();
  const db = getDb();
  const month = '2026-12';
  if (!isValidMonth(month)) throw new Error('bad month');
  const emails = ['ritesh.prajapati@vayuguard.com', 'stanzin.paldan@vayuguard.com'];
  const policy = await getPayPolicy();
  const holidays = new Set((await db.collection('holidays').find({}).toArray()).map((h) => String(h.date)));

  for (const email of emails) {
    const user = await db.collection('users').findOne({ email });
    if (!user) {
      console.log(`missing user ${email}`);
      continue;
    }
    const logins = await db.collection('login_log').find({ email }).toArray();
    const activity = new Map<string, { loginAt: Date | null; logoutAt?: Date | null }>();
    for (const row of logins) {
      const at = (row.enterAt || row.loginAt) as Date | undefined;
      if (!at) continue;
      const day = istDayKey(new Date(at));
      if (!day.startsWith(month)) continue;
      const prev = activity.get(day);
      if (!prev?.loginAt || new Date(at) < prev.loginAt) {
        activity.set(day, { loginAt: new Date(at), logoutAt: row.exitAt ? new Date(row.exitAt as Date) : null });
      }
    }
    const leaves = (await db.collection('leave_requests').find({ email, status: 'approved' }).toArray()) as unknown as LeaveRequestDoc[];
    const punches = await db.collection('attendance_punches').find({ email, day: { $regex: `^${month}` } }).toArray();
    const punchMap = new Map<string, PunchDay>();
    for (const p of punches) {
      punchMap.set(String(p.day), {
        type: String(p.type || 'office'),
        entryAt: p.entryAt ? new Date(p.entryAt as Date) : null,
        exitAt: p.exitAt ? new Date(p.exitAt as Date) : null,
        entryVerified: Boolean(p.entryVerified),
        exitVerified: Boolean(p.exitVerified),
        incomplete: Boolean(p.incomplete)
      });
    }
    const result = computeEmployeeMonth({
      month,
      employee: {
        email,
        name: String((user.profile as { name?: string } | undefined)?.name || email),
        monthlySalary: Number(user.monthlySalary) || 0,
        joinedDay: user.createdAt ? istDayKey(new Date(user.createdAt as Date)) : null
      },
      activity,
      approvedLeaves: leaves,
      holidays,
      punches: punchMap,
      policy,
      now: new Date('2026-12-30T12:00:00+05:30')
    });
    const presentish = result.days.filter((d) => ['present', 'half_day', 'wfh', 'site', 'external'].includes(d.status)).length;
    console.log(
      `${email}: loginDays=${activity.size} punches=${punchMap.size} presentish=${presentish} payable=${result.payable} absent=${result.counts.absent}`
    );
    if (activity.size === 0) {
      throw new Error(`No December login_log rows for ${email}`);
    }
  }
  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  await closeDb().catch(() => {});
  process.exit(1);
});
