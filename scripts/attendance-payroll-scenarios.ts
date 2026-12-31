/**
 * Scenario checks for attendance punches, overtime, extra days, and historical login fallback.
 * Run: npx tsx scripts/attendance-payroll-scenarios.ts
 */
import {
  computeEmployeeMonth,
  durationHours,
  potentialOvertimeHours,
  type LeaveRequestDoc,
  type PunchDay
} from '../server/attendanceCalc.ts';
import { extraDayAmount, overtimeAmount, DEFAULT_PAY_POLICY } from '../server/payPolicy.ts';
import { isEmployeeLoginAllowed } from '../server/istTime.ts';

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

const holidays = new Set(['2026-12-25']);
const employee = { email: 'ritesh.prajapati@vayuguard.com', name: 'Ritesh Kumar Prajapati', monthlySalary: 30000, joinedDay: '2026-01-01' };

function punch(partial: Partial<PunchDay> & { entryAt: Date }): PunchDay {
  return {
    type: 'office',
    exitAt: null,
    entryVerified: true,
    exitVerified: false,
    incomplete: !partial.exitAt,
    ...partial
  };
}

console.log('\nAttendance payroll scenarios\n');

const morning = new Date('2026-12-07T09:30:00+05:30');
const evening = new Date('2026-12-07T19:00:00+05:30');
assert(durationHours(morning, evening) === 9.5, 'working duration is exit minus entry');
assert(potentialOvertimeHours('2026-12-07', morning, evening) === 1, 'potential overtime is time after 6:00 PM');

const historical = computeEmployeeMonth({
  month: '2026-12',
  employee,
  holidays,
  now: new Date('2026-12-30T12:00:00+05:30'),
  activity: new Map([
    ['2026-12-01', { loginAt: new Date('2026-12-01T09:20:00+05:30'), logoutAt: new Date('2026-12-01T18:05:00+05:30') }],
    ['2026-12-02', { loginAt: new Date('2026-12-02T10:20:00+05:30') }]
  ]),
  approvedLeaves: [
    {
      id: 'wfh-1',
      email: employee.email,
      name: employee.name,
      type: 'WFH',
      fromDate: '2026-12-03',
      toDate: '2026-12-03',
      reason: 'WFH',
      status: 'approved',
      grantedByAdmin: false,
      requestedBy: employee.email,
      createdAt: new Date()
    } satisfies LeaveRequestDoc
  ]
});
assert(historical.days.find((d) => d.date === '2026-12-01')?.status === 'present', 'historical December login still counts as present');
assert(historical.days.find((d) => d.date === '2026-12-02')?.status === 'present', 'historical late login stays present');
assert(historical.days.find((d) => d.date === '2026-12-02')?.late === true, 'historical late login is marked late');
assert(historical.counts.lateDays === 1 && historical.counts.halfDay === 0, 'one late day does not deduct a half day');
assert(historical.days.find((d) => d.date === '2026-12-03')?.status === 'wfh', 'approved WFH still counts as a paid WFH day');
assert(historical.payable > 0, 'historical December salary still calculates');

const punches = new Map<string, PunchDay>([
  ['2026-12-07', punch({ entryAt: new Date('2026-12-07T09:10:00+05:30'), exitAt: new Date('2026-12-07T19:00:00+05:30'), exitVerified: true, incomplete: false })],
  ['2026-12-08', punch({ type: 'wfh', entryAt: new Date('2026-12-08T09:00:00+05:30'), exitAt: new Date('2026-12-08T18:00:00+05:30'), exitVerified: true, incomplete: false })],
  ['2026-12-09', punch({ type: 'site', entryAt: new Date('2026-12-09T09:05:00+05:30'), exitAt: new Date('2026-12-09T18:10:00+05:30'), exitVerified: true, incomplete: false })],
  ['2026-12-10', punch({ entryAt: new Date('2026-12-10T09:00:00+05:30') })],
  ['2026-12-13', punch({ entryAt: new Date('2026-12-13T09:00:00+05:30'), exitAt: new Date('2026-12-13T19:30:00+05:30'), type: 'extra', exitVerified: true, incomplete: false })]
]);

const live = computeEmployeeMonth({
  month: '2026-12',
  employee,
  holidays,
  now: new Date('2026-12-30T12:00:00+05:30'),
  activity: new Map(),
  approvedLeaves: [],
  punches,
  approvedOvertime: [{ fromDate: '2026-12-07', toDate: '2026-12-07', hours: 1 }],
  approvedExtraDays: new Set(['2026-12-13']),
  policy: DEFAULT_PAY_POLICY
});

assert(live.days.find((d) => d.date === '2026-12-07')?.status === 'present', 'verified office punch is present');
assert((live.days.find((d) => d.date === '2026-12-07')?.potentialOtHours || 0) === 1, 'exit after 6 PM records potential overtime');
assert(live.days.find((d) => d.date === '2026-12-08')?.status === 'wfh', 'WFH punch is typed WFH');
assert(live.days.find((d) => d.date === '2026-12-09')?.status === 'site', 'site punch is typed Site Work');
assert(live.days.find((d) => d.date === '2026-12-10')?.status === 'incomplete', 'missing exit stays incomplete');
assert(live.days.find((d) => d.date === '2026-12-13')?.status === 'extra', 'Sunday work is an extra day, not a normal present day');
assert(live.overtimeHours === 1 && live.overtimePay > 0, 'only approved overtime enters salary');
assert(live.extraDayPay > 0, 'approved extra day adds extra-day pay');
assert(live.payable === Math.round((live.monthlySalary - live.deduction + live.overtimePay + live.extraDayPay) * 100) / 100, 'payable uses base + OT + extra day - deductions');

const midJoin = computeEmployeeMonth({
  month: '2026-12',
  employee: { ...employee, joinedDay: '2026-12-15' },
  holidays,
  now: new Date('2026-12-30T12:00:00+05:30'),
  activity: new Map([['2026-12-16', { loginAt: new Date('2026-12-16T09:00:00+05:30') }]]),
  approvedLeaves: []
});
assert(midJoin.days.find((d) => d.date === '2026-12-01')?.status === 'not_joined', 'mid-month join skips days before createdAt');
assert(midJoin.days.find((d) => d.date === '2026-12-16')?.status === 'present', 'days after joining still count');

const punchEra = computeEmployeeMonth({
  month: '2026-12',
  employee,
  holidays,
  now: new Date('2026-12-30T19:00:00+05:30'),
  activity: new Map([['2026-12-30', { loginAt: new Date('2026-12-30T09:00:00+05:30') }]]),
  approvedLeaves: []
});
assert(punchEra.days.find((d) => d.date === '2026-12-30')?.status === 'absent', 'from 30 Dec a login without a punch is not attendance');

const latePunches = new Map<string, PunchDay>([
  ['2026-12-01', punch({ entryAt: new Date('2026-12-01T10:20:00+05:30'), exitAt: new Date('2026-12-01T18:00:00+05:30'), exitVerified: true, incomplete: false })],
  ['2026-12-03', punch({ entryAt: new Date('2026-12-03T10:40:00+05:30'), exitAt: new Date('2026-12-03T18:00:00+05:30'), exitVerified: true, incomplete: false })],
  ['2026-12-08', punch({ entryAt: new Date('2026-12-08T11:00:00+05:30'), exitAt: new Date('2026-12-08T18:00:00+05:30'), exitVerified: true, incomplete: false })],
  ['2026-12-09', punch({ entryAt: new Date('2026-12-09T09:10:00+05:30'), exitAt: new Date('2026-12-09T18:00:00+05:30'), exitVerified: true, incomplete: false })]
]);
const twoLate = computeEmployeeMonth({
  month: '2026-12',
  employee,
  holidays,
  now: new Date('2026-12-30T19:00:00+05:30'),
  activity: new Map(),
  approvedLeaves: [],
  punches: new Map([...latePunches].slice(0, 2))
});
assert(twoLate.counts.lateDays === 2 && twoLate.counts.halfDay === 0, 'two late days do not deduct a half day');
const threeLate = computeEmployeeMonth({
  month: '2026-12',
  employee,
  holidays,
  now: new Date('2026-12-30T19:00:00+05:30'),
  activity: new Map(),
  approvedLeaves: [],
  punches: latePunches
});
assert(threeLate.counts.lateDays === 3 && threeLate.counts.halfDay === 1, 'every 3 late days deduct one half day');
assert(threeLate.days.find((d) => d.date === '2026-12-01')?.status === 'present', 'a late day still counts as present');
assert(threeLate.deductedDays >= 0.5, 'three late days deduct half a day of salary');

assert(overtimeAmount(2, 30000, 25, { ...DEFAULT_PAY_POLICY, overtimeMethod: 'hourly' }) > 0, 'hourly overtime uses salary / (working days x 8)');
assert(extraDayAmount(30000, 25, { ...DEFAULT_PAY_POLICY, extraDayMethod: 'comp_leave' }) === 0, 'compensatory leave does not also pay extra-day amount');
assert(isEmployeeLoginAllowed(new Date('2026-12-30T09:00:00+05:30')), 'default login window still opens at 8 AM');
assert(!isEmployeeLoginAllowed(new Date('2026-12-30T19:00:00+05:30')), 'default login window still closes at 6 PM');

console.log(`\n${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
