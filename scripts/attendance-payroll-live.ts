/**
 * Live punch checks against MongoDB. Uses a temporary punch and deletes it afterwards.
 * Run: npx tsx scripts/attendance-payroll-live.ts
 */
import dotenv from 'dotenv';
import { connectDb, closeDb, getDb } from '../server/db.ts';
import { markEntry, markExit } from '../server/attendancePunch.ts';
import { getOfficeFence } from '../server/office.ts';
import { istDayKey } from '../server/istTime.ts';

dotenv.config();

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${label}`);
  }
}

async function main() {
  await connectDb();
  const db = getDb();
  const employee = await db.collection('users').findOne({ role: 'employee' });
  if (!employee) throw new Error('No employee found for live punch checks');
  const email = String(employee.email).toLowerCase();
  const name = String((employee.profile as { name?: string } | undefined)?.name || email);
  const userId = String(employee.id);
  const day = istDayKey();
  const existing = await db.collection('attendance_punches').findOne({ email, day });
  if (existing) {
    console.log(`skipping live punch writes; ${email} already has a punch for ${day}`);
  }

  const missingGps = await markEntry({ userId, email, name, gps: null });
  assert(missingGps.ok === false && missingGps.code === 'gps_required', 'GPS is required to mark entry');

  const office = await getOfficeFence();
  if (office && !existing) {
    const outside = await markEntry({
      userId,
      email,
      name,
      gps: { lat: office.lat + 1, lng: office.lng + 1, accuracy: 10 }
    });
    assert(outside.ok === false && (outside.code === 'outside_office' || outside.code === 'poor_accuracy'), 'outside the office fence is not verified attendance');

    const first = await markEntry({
      userId,
      email,
      name,
      gps: { lat: office.lat, lng: office.lng, accuracy: 8 }
    });
    assert(first.ok === true, 'inside the office fence marks entry');
    const second = await markEntry({
      userId,
      email,
      name,
      gps: { lat: office.lat, lng: office.lng, accuracy: 8 }
    });
    assert(second.ok === false && second.code === 'already_entered', 'double entry is rejected');
    const denied = await markExit({ userId, email, name, gps: null });
    assert(denied.ok === false && denied.code === 'gps_required', 'GPS is required to mark exit');
    const exit = await markExit({
      userId,
      email,
      name,
      gps: { lat: office.lat, lng: office.lng, accuracy: 8 }
    });
    assert(exit.ok === true, 'inside the office fence marks exit');
    const again = await markExit({
      userId,
      email,
      name,
      gps: { lat: office.lat, lng: office.lng, accuracy: 8 }
    });
    assert(again.ok === false && again.code === 'already_exited', 'double exit is rejected');

    await db.collection('attendance_punches').deleteOne({ email, day });
    await db.collection('login_log').deleteMany({ email, punchId: `punch-${day}-${email}` });
    await db.collection('attendance_audit').deleteMany({ email, day, action: { $in: ['entry', 'exit'] } });
  } else if (!office) {
    console.log('office fence is not configured; skipped inside/outside fence writes');
  }

  const ritesh = await db.collection('login_log').countDocuments({ email: 'ritesh.prajapati@vayuguard.com' });
  const stanzin = await db.collection('login_log').countDocuments({ email: 'stanzin.paldan@vayuguard.com' });
  assert(ritesh > 0 && stanzin > 0, 'historical December login rows are still stored');

  await closeDb();
  console.log(`\n${passed} passed, ${failed} failed\n`);
  if (failed) process.exit(1);
}

main().catch(async (err) => {
  console.error(err);
  await closeDb().catch(() => {});
  process.exit(1);
});
