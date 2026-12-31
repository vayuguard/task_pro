import { randomUUID } from 'node:crypto';
import type { Response, Router } from 'express';
import { getDb } from './db.ts';
import { getSession } from './auth/session.ts';
import { requireAuth, requireAdmin, type AuthedRequest } from './middleware/auth.ts';
import { istDayBounds, istDayKey } from './istTime.ts';
import { notifyUser } from './push.ts';
import { buildXlsx, type CellValue, type SheetSpec } from './xlsx.ts';
import {
  DAY_STATUS_LABEL,
  MONTHLY_QUOTA,
  computeEmployeeMonth,
  currentIstMonth,
  daysOfMonth,
  expandRange,
  isValidDay,
  isValidMonth,
  weekdayOf,
  workingDaysOfMonth,
  type DayActivity,
  type LeaveRequestDoc,
  type LeaveType,
  type MonthResult,
  type PunchDay
} from './attendanceCalc.ts';
import { getPayPolicy } from './payPolicy.ts';

const EMPLOYEE_TYPES: LeaveType[] = ['CL', 'SL', 'WFH'];
const ADMIN_TYPES: LeaveType[] = ['CL', 'SL', 'LEAVE', 'WFH'];
const MAX_SPAN_DAYS = 31;
const MAX_PAST_DAYS_FOR_EMPLOYEE = 7;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const reportTokens = new Map<string, { month: string; exp: number }>();

function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

function csv(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function strip<T extends Record<string, unknown>>(doc: T) {
  const { _id, ...rest } = doc as Record<string, unknown>;
  void _id;
  return rest;
}

function monthRange(month: string) {
  const days = daysOfMonth(month);
  const first = days[0];
  const last = days[days.length - 1];
  const [fy, fm, fd] = first.split('-').map(Number);
  const [ly, lm, ld] = last.split('-').map(Number);
  return {
    first,
    last,
    start: istDayBounds(new Date(Date.UTC(fy, fm - 1, fd, 12, 0))).start,
    end: istDayBounds(new Date(Date.UTC(ly, lm - 1, ld, 12, 0))).end
  };
}

function fmtTime(value: string | Date | null | undefined) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d);
}

function fmtDateTime(value: string | Date | null | undefined) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${istDayKey(d)} ${fmtTime(d)}`;
}

function placeText(loc: { label?: string; lat?: number; lng?: number } | null | undefined) {
  if (!loc) return null;
  if (loc.label) return String(loc.label);
  if (typeof loc.lat === 'number' && typeof loc.lng === 'number') {
    return `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
  }
  return null;
}

interface EmployeeRow {
  id: string;
  email: string;
  name: string;
  monthlySalary: number;
  joinedDay: string | null;
  workDays?: number[];
}

async function loadMonthResults(month: string, onlyEmail?: string): Promise<MonthResult[]> {
  const db = getDb();
  const { first, last, start, end } = monthRange(month);

  const userDocs = await db
    .collection('users')
    .find({ role: 'employee', ...(onlyEmail ? { email: onlyEmail } : {}) })
    .project({ password: 0 })
    .toArray();

  const employees: EmployeeRow[] = userDocs.map((u) => ({
    id: String(u.id || ''),
    email: String(u.email || '').toLowerCase(),
    name: String((u.profile as { name?: string } | undefined)?.name || u.email || ''),
    monthlySalary: Number(u.monthlySalary) || 0,
    joinedDay: u.createdAt ? istDayKey(new Date(u.createdAt as Date)) : null
  }));
  if (employees.length === 0) return [];

  const emails = employees.map((e) => e.email);

  const [logins, events, leaves, holidayDocs, exceptionDocs, punches, workReqs, adjustments, policy] = await Promise.all([
    db
      .collection('login_log')
      .find({
        email: { $in: emails },
        $or: [
          { enterAt: { $gte: start, $lte: end } },
          { loginAt: { $gte: start, $lte: end } }
        ]
      })
      .toArray(),
    db
      .collection('location_events')
      .find({ email: { $in: emails }, at: { $gte: start, $lte: end } })
      .sort({ at: 1 })
      .toArray(),
    db
      .collection('leave_requests')
      .find({
        email: { $in: emails },
        status: 'approved',
        fromDate: { $lte: last },
        toDate: { $gte: first }
      })
      .toArray(),
    db.collection('holidays').find({}).toArray(),
    db.collection('schedule_exceptions').find({ email: { $in: emails } }).toArray(),
    db
      .collection('attendance_punches')
      .find({ email: { $in: emails }, day: { $gte: first, $lte: last } })
      .toArray(),
    db
      .collection('work_requests')
      .find({
        email: { $in: emails },
        status: 'approved',
        fromDate: { $lte: last },
        toDate: { $gte: first }
      })
      .toArray(),
    db.collection('payroll_adjustments').find({ email: { $in: emails }, month }).toArray(),
    getPayPolicy()
  ]);

  const holidays = new Set(holidayDocs.map((h) => String(h.date)));
  const workDaysByEmail = new Map<string, number[]>();
  for (const ex of exceptionDocs) {
    if (Array.isArray(ex.workDays) && ex.workDays.length) {
      workDaysByEmail.set(String(ex.email).toLowerCase(), ex.workDays as number[]);
    }
  }

  const activity = new Map<string, Map<string, DayActivity>>();
  const slot = (email: string, day: string) => {
    let byDay = activity.get(email);
    if (!byDay) {
      byDay = new Map();
      activity.set(email, byDay);
    }
    let a = byDay.get(day);
    if (!a) {
      a = { loginAt: null };
      byDay.set(day, a);
    }
    return a;
  };

  for (const l of logins) {
    const email = String(l.email || '').toLowerCase();
    const at = (l.enterAt || l.loginAt) as Date | undefined;
    if (!email || !at) continue;
    const day = istDayKey(new Date(at));
    const a = slot(email, day);
    if (!a.loginAt || new Date(at) < new Date(a.loginAt)) {
      a.loginAt = new Date(at);
      a.loginLocation = placeText(l.enterLocation as { label?: string; lat?: number; lng?: number } | null);
    }
    if (l.exitAt) a.logoutAt = new Date(l.exitAt as Date);
  }
  for (const ev of events) {
    const email = String(ev.email || '').toLowerCase();
    if (!email || !ev.at) continue;
    const at = new Date(ev.at as Date);
    const a = slot(email, istDayKey(at));
    if (ev.kind === 'office_enter' && !a.officeEnterAt) a.officeEnterAt = at;
    if (ev.kind === 'office_leave') a.officeLeaveAt = at;
  }

  const leavesByEmail = new Map<string, LeaveRequestDoc[]>();
  for (const doc of leaves) {
    const email = String(doc.email).toLowerCase();
    const list = leavesByEmail.get(email) || [];
    list.push(strip(doc) as unknown as LeaveRequestDoc);
    leavesByEmail.set(email, list);
  }

  const punchesByEmail = new Map<string, Map<string, PunchDay>>();
  for (const p of punches) {
    const email = String(p.email || '').toLowerCase();
    const day = String(p.day || '');
    if (!email || !day) continue;
    let byDay = punchesByEmail.get(email);
    if (!byDay) {
      byDay = new Map();
      punchesByEmail.set(email, byDay);
    }
    byDay.set(day, {
      type: String(p.type || 'office'),
      entryAt: p.entryAt ? new Date(p.entryAt as Date) : null,
      exitAt: p.exitAt ? new Date(p.exitAt as Date) : null,
      entryVerified: Boolean(p.entryVerified),
      exitVerified: Boolean(p.exitVerified),
      incomplete: Boolean(p.incomplete),
      entryLocation: placeText(p.entryLocation as { label?: string; lat?: number; lng?: number } | null)
    });
  }

  const overtimeByEmail = new Map<string, Array<{ fromDate: string; toDate: string; hours: number }>>();
  const extraByEmail = new Map<string, Set<string>>();
  for (const req of workReqs) {
    const email = String(req.email || '').toLowerCase();
    if (req.kind === 'overtime') {
      const list = overtimeByEmail.get(email) || [];
      list.push({ fromDate: String(req.fromDate), toDate: String(req.toDate), hours: Number(req.hours) || 0 });
      overtimeByEmail.set(email, list);
    }
    if (req.kind === 'extra_day') {
      const set = extraByEmail.get(email) || new Set<string>();
      for (const day of expandRange(String(req.fromDate), String(req.toDate))) set.add(day);
      extraByEmail.set(email, set);
    }
  }

  const allowByEmail = new Map<string, { allowances: number; extraDeductions: number }>();
  for (const adj of adjustments) {
    const email = String(adj.email || '').toLowerCase();
    const cur = allowByEmail.get(email) || { allowances: 0, extraDeductions: 0 };
    if (adj.kind === 'deduction') cur.extraDeductions += Number(adj.amount) || 0;
    else cur.allowances += Number(adj.amount) || 0;
    allowByEmail.set(email, cur);
  }

  const now = new Date();
  return employees
    .map((emp) => {
      const adj = allowByEmail.get(emp.email) || { allowances: 0, extraDeductions: 0 };
      return computeEmployeeMonth({
        month,
        employee: { ...emp, workDays: workDaysByEmail.get(emp.email) },
        activity: activity.get(emp.email) || new Map(),
        approvedLeaves: leavesByEmail.get(emp.email) || [],
        holidays,
        now,
        punches: punchesByEmail.get(emp.email),
        approvedOvertime: overtimeByEmail.get(emp.email) || [],
        approvedExtraDays: extraByEmail.get(emp.email),
        allowances: adj.allowances,
        extraDeductions: adj.extraDeductions,
        policy
      });
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function totalsOf(results: MonthResult[]) {
  const sum = (fn: (r: MonthResult) => number) => Math.round(results.reduce((a, r) => a + fn(r), 0) * 100) / 100;
  return {
    salary: sum((r) => r.monthlySalary),
    deduction: sum((r) => r.deduction),
    payable: sum((r) => r.payable),
    overtimePay: sum((r) => r.overtimePay),
    extraDayPay: sum((r) => r.extraDayPay)
  };
}

async function buildReport(month: string): Promise<Buffer> {
  const results = await loadMonthResults(month);
  const db = getDb();
  const { first, last } = monthRange(month);
  const holidayDocs = await db.collection('holidays').find({}).toArray();
  const holidays = new Set(holidayDocs.map((h) => String(h.date)));
  const workingDays = workingDaysOfMonth(month, holidays).length;
  const requests = await db
    .collection('leave_requests')
    .find({ fromDate: { $lte: last }, toDate: { $gte: first } })
    .sort({ fromDate: 1 })
    .toArray();

  const H = (s: string): CellValue => ({ v: s, s: 'header' });
  const money = (n: number): CellValue => ({ v: n, s: 'money' });
  const totals = totalsOf(results);
  const sumCount = (fn: (r: MonthResult) => number) =>
    Math.round(results.reduce((a, r) => a + fn(r), 0) * 100) / 100;

  const summaryRows: CellValue[][] = [
    [{ v: `Attendance & Salary Report - ${monthLabel(month)}`, s: 'title' }],
    [`Generated (IST): ${fmtDateTime(new Date())}   |   Working days in month: ${workingDays}   |   Employees: ${results.length}`],
    [],
    [
      H('Employee'),
      H('Email'),
      H('Monthly Salary'),
      H('Working Days'),
      H('Present'),
      H('Work From Home'),
      H('Casual Leave (CL)'),
      H('Sick Leave (SL)'),
      H('Admin Leave (Paid)'),
      H('Unpaid Leave'),
      H('Absent'),
      H('Late days'),
      H('Half Days'),
      H('Site'),
      H('External'),
      H('Extra days'),
      H('Incomplete'),
      H('Paid Days'),
      H('Deducted Days'),
      H('Per-Day Salary'),
      H('Deduction'),
      H('Approved OT hours'),
      H('OT pay'),
      H('Extra-day pay'),
      H('Allowances'),
      H('Payable Salary')
    ],
    ...results.map((r): CellValue[] => [
      r.name,
      r.email,
      money(r.monthlySalary),
      r.workingDays,
      r.counts.present,
      r.counts.wfh,
      r.counts.cl,
      r.counts.sl,
      r.counts.adminLeave,
      r.counts.unpaidLeave,
      r.counts.absent,
      r.counts.lateDays,
      r.counts.halfDay,
      r.counts.site,
      r.counts.external,
      r.counts.extra,
      r.counts.incomplete,
      r.paidDays,
      r.deductedDays,
      money(r.perDaySalary),
      money(r.deduction),
      r.overtimeHours,
      money(r.overtimePay),
      money(r.extraDayPay),
      money(r.allowances),
      { v: r.payable, s: 'boldMoney' }
    ]),
    [
      { v: 'TOTAL', s: 'bold' },
      '',
      { v: totals.salary, s: 'boldMoney' },
      '',
      { v: sumCount((r) => r.counts.present), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.wfh), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.cl), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.sl), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.adminLeave), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.unpaidLeave), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.absent), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.lateDays), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.halfDay), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.site), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.external), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.extra), s: 'boldNumber' },
      { v: sumCount((r) => r.counts.incomplete), s: 'boldNumber' },
      { v: sumCount((r) => r.paidDays), s: 'boldNumber' },
      { v: sumCount((r) => r.deductedDays), s: 'boldNumber' },
      '',
      { v: totals.deduction, s: 'boldMoney' },
      { v: sumCount((r) => r.overtimeHours), s: 'boldNumber' },
      { v: totals.overtimePay, s: 'boldMoney' },
      { v: totals.extraDayPay, s: 'boldMoney' },
      { v: sumCount((r) => r.allowances), s: 'boldMoney' },
      { v: totals.payable, s: 'boldMoney' }
    ],
    [],
    [{ v: `Total amount to pay for ${monthLabel(month)}`, s: 'bold' }, '', { v: totals.payable, s: 'boldMoney' }]
  ];

  const dailyRows: CellValue[][] = [
    [
      H('Date'),
      H('Day'),
      H('Employee'),
      H('Email'),
      H('Status'),
      H('First Login (IST)'),
      H('Login Location'),
      H('Office Enter'),
      H('Office Leave'),
      H('Logout'),
      H('Hours'),
      H('Potential OT'),
      H('Approved OT'),
      H('Note')
    ]
  ];
  for (const r of results) {
    for (const d of r.days) {
      if (d.status === 'not_joined') continue;
      dailyRows.push([
        d.date,
        WEEKDAY_NAMES[weekdayOf(d.date)],
        r.name,
        r.email,
        d.label,
        fmtTime(d.loginAt),
        d.loginLocation || '',
        fmtTime(d.officeEnterAt),
        fmtTime(d.officeLeaveAt),
        fmtTime(d.logoutAt),
        d.durationHours || 0,
        d.potentialOtHours || 0,
        d.approvedOtHours || 0,
        d.note
      ]);
    }
  }

  const typeLabel: Record<string, string> = {
    CL: 'Casual Leave',
    SL: 'Sick Leave',
    LEAVE: 'Leave (admin)',
    WFH: 'Work From Home'
  };
  const leaveRows: CellValue[][] = [
    [
      H('Employee'),
      H('Email'),
      H('Type'),
      H('From'),
      H('To'),
      H('Calendar Days'),
      H('Status'),
      H('Source'),
      H('Reason'),
      H('Decided By'),
      H('Decided At (IST)'),
      H('Note')
    ],
    ...requests.map((q): CellValue[] => [
      String(q.name || ''),
      String(q.email || ''),
      typeLabel[String(q.type)] || String(q.type),
      String(q.fromDate),
      String(q.toDate),
      expandRange(String(q.fromDate), String(q.toDate)).length,
      String(q.status),
      q.grantedByAdmin ? 'Granted by admin (paid)' : 'Employee request',
      String(q.reason || ''),
      String(q.decidedBy || ''),
      fmtDateTime(q.decidedAt as Date | undefined),
      String(q.decisionNote || '')
    ])
  ];

  const rules: CellValue[][] = [
    [{ v: 'How this report is calculated', s: 'title' }],
    [],
    ['Working days = Monday-Saturday minus company holidays (Sundays are weekly off).'],
    ['Per-day salary = Monthly salary / working days in the month.'],
    [`Leave quota per employee per month: ${MONTHLY_QUOTA.CL} Casual Leave (CL) + ${MONTHLY_QUOTA.SL} Sick Leave (SL).`],
    ['Approved employee leave beyond the CL/SL quota is unpaid and counted as absent.'],
    ['Leave granted directly by admin is paid and does not use the employee quota.'],
    ['First entry at or after 10:15 AM IST is late. Every 3 late days in the month deduct 0.5 day salary. Late days may be consecutive or not.'],
    ['No login on a working day and no approved leave / WFH = absent (1 day deducted).'],
    ['Approved Work From Home counts as a fully paid present day.'],
    ['Payable salary = Monthly salary - attendance deductions + approved overtime + approved extra-day pay + allowances - extra deductions.'],
    ['Incomplete days (entry without exit) are unpaid until exit is marked or an admin corrects the record.'],
    ['Days without a punch fall back to the earlier first-login attendance record.'],
    ['Days before an employee account was created are not deducted.']
  ];

  const sheets: SheetSpec[] = [
    {
      name: 'Summary',
      rows: summaryRows,
      colWidths: [24, 30, 15, 13, 10, 15, 17, 15, 18, 13, 10, 11, 11, 14, 15, 14, 16],
      freezeRows: 4
    },
    {
      name: 'Daily Detail',
      rows: dailyRows,
      colWidths: [12, 7, 24, 30, 30, 16, 48, 14, 14, 12, 40],
      freezeRows: 1
    },
    {
      name: 'Leave Requests',
      rows: leaveRows,
      colWidths: [24, 30, 18, 12, 12, 14, 12, 24, 40, 24, 22, 30],
      freezeRows: 1
    },
    { name: 'Rules', rows: rules, colWidths: [110] }
  ];
  void DAY_STATUS_LABEL;
  return buildXlsx(sheets);
}

async function notifyAdmins(title: string, body: string) {
  try {
    const admins = await getDb().collection('users').find({ role: 'admin' }).project({ id: 1 }).toArray();
    await Promise.all(admins.map((a) => notifyUser(String(a.id), { title, body, data: { screen: 'Leave' } })));
  } catch {
    /* best effort */
  }
}

export function registerAttendanceRoutes(router: Router) {
  // ---------- Salary ----------
  router.put('/employees/:id/salary', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const salary = Number((req.body as { monthlySalary?: unknown }).monthlySalary);
      if (!Number.isFinite(salary) || salary < 0) {
        res.status(400).json({ ok: false, error: 'Monthly salary must be a number of 0 or more.' });
        return;
      }
      const result = await getDb()
        .collection('users')
        .updateOne({ id: req.params.id, role: 'employee' }, { $set: { monthlySalary: Math.round(salary * 100) / 100 } });
      if (!result.matchedCount) {
        res.status(404).json({ ok: false, error: 'Employee not found.' });
        return;
      }
      res.json({ ok: true, monthlySalary: salary });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // ---------- Leave / WFH requests ----------
  router.get('/leave-requests', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const month = String(req.query.month || '');
      const status = String(req.query.status || '');
      const query: Record<string, unknown> = {};
      if (session.role !== 'admin') query.email = session.email.toLowerCase();
      else if (req.query.email) query.email = String(req.query.email).toLowerCase();
      if (['pending', 'approved', 'rejected'].includes(status)) query.status = status;
      if (isValidMonth(month)) {
        const days = daysOfMonth(month);
        query.fromDate = { $lte: days[days.length - 1] };
        query.toDate = { $gte: days[0] };
      }
      const docs = await getDb()
        .collection('leave_requests')
        .find(query)
        .sort({ createdAt: -1 })
        .limit(400)
        .toArray();
      res.json({ ok: true, requests: docs.map((d) => strip(d)) });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/leave-requests', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const body = req.body as {
        type?: string;
        fromDate?: string;
        toDate?: string;
        reason?: string;
        email?: string;
      };
      const isAdmin = session.role === 'admin';
      const type = String(body.type || '').toUpperCase() as LeaveType;
      const allowed = isAdmin ? ADMIN_TYPES : EMPLOYEE_TYPES;
      if (!allowed.includes(type)) {
        res.status(400).json({ ok: false, error: `Type must be one of: ${allowed.join(', ')}.` });
        return;
      }
      const fromDate = body.fromDate;
      const toDate = body.toDate || body.fromDate;
      if (!isValidDay(fromDate) || !isValidDay(toDate) || toDate < fromDate) {
        res.status(400).json({ ok: false, error: 'Choose a valid date range.' });
        return;
      }
      const span = expandRange(fromDate, toDate).length;
      if (span > MAX_SPAN_DAYS) {
        res.status(400).json({ ok: false, error: `A request can cover at most ${MAX_SPAN_DAYS} days.` });
        return;
      }

      const db = getDb();
      let targetEmail = session.email.toLowerCase();
      if (isAdmin) {
        targetEmail = String(body.email || '').toLowerCase();
        if (!targetEmail) {
          res.status(400).json({ ok: false, error: 'Choose the employee this is for.' });
          return;
        }
      } else {
        const earliest = new Date(Date.now() - MAX_PAST_DAYS_FOR_EMPLOYEE * 86_400_000);
        if (fromDate < istDayKey(earliest)) {
          res.status(400).json({
            ok: false,
            error: `You can only request dates from the last ${MAX_PAST_DAYS_FOR_EMPLOYEE} days onward.`
          });
          return;
        }
      }

      const target = await db.collection('users').findOne({ email: targetEmail, role: 'employee' });
      if (!target) {
        res.status(404).json({ ok: false, error: 'Employee not found.' });
        return;
      }

      const overlap = await db.collection('leave_requests').findOne({
        email: targetEmail,
        status: { $in: ['pending', 'approved'] },
        fromDate: { $lte: toDate },
        toDate: { $gte: fromDate }
      });
      if (overlap) {
        res.status(409).json({
          ok: false,
          error: `There is already a ${String(overlap.status)} request (${String(overlap.fromDate)} to ${String(
            overlap.toDate
          )}) covering these dates.`
        });
        return;
      }

      const name = String((target.profile as { name?: string } | undefined)?.name || targetEmail);
      const now = new Date();
      const doc: LeaveRequestDoc = {
        id: `lr-${Date.now()}-${randomUUID().slice(0, 6)}`,
        email: targetEmail,
        name,
        type,
        fromDate,
        toDate,
        reason: String(body.reason || '').trim().slice(0, 500),
        status: isAdmin ? 'approved' : 'pending',
        grantedByAdmin: isAdmin,
        requestedBy: session.email.toLowerCase(),
        createdAt: now,
        ...(isAdmin ? { decidedBy: session.email.toLowerCase(), decidedAt: now } : {})
      };
      await db.collection('leave_requests').insertOne({ ...doc });

      // Warn the employee if this would exceed the monthly CL/SL quota.
      let warning = '';
      if (!isAdmin && type !== 'WFH') {
        const month = fromDate.slice(0, 7);
        const mine = await db
          .collection('leave_requests')
          .find({
            email: targetEmail,
            grantedByAdmin: false,
            type: { $in: ['CL', 'SL'] },
            status: { $in: ['pending', 'approved'] },
            fromDate: { $lte: `${month}-31` },
            toDate: { $gte: `${month}-01` },
            id: { $ne: doc.id }
          })
          .toArray();
        const used = mine.filter((m) => m.type === type).length;
        if (used >= 1) {
          warning = `You already have a ${type} request this month. Only ${MONTHLY_QUOTA[type as 'CL' | 'SL']} ${type} per month is paid - extra days will be treated as absent.`;
        }
      }

      if (isAdmin) {
        notifyUser(String(target.id), {
          title: type === 'WFH' ? 'Work from home granted' : 'Leave granted',
          body: `${fromDate}${toDate !== fromDate ? ` to ${toDate}` : ''} (${type})`,
          data: { screen: 'Leave' }
        }).catch(() => {});
      } else {
        notifyAdmins(
          `${type === 'WFH' ? 'WFH' : 'Leave'} request from ${name}`,
          `${fromDate}${toDate !== fromDate ? ` to ${toDate}` : ''} (${type})`
        ).catch(() => {});
      }

      res.json({ ok: true, request: doc, warning });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/leave-requests/:id/decision', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const { decision, note } = req.body as { decision?: string; note?: string };
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ ok: false, error: 'Decision must be approved or rejected.' });
        return;
      }
      const db = getDb();
      const existing = await db.collection('leave_requests').findOne({ id: req.params.id });
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Request not found.' });
        return;
      }
      if (existing.status !== 'pending') {
        res.status(409).json({ ok: false, error: `This request is already ${String(existing.status)}.` });
        return;
      }
      await db.collection('leave_requests').updateOne(
        { id: req.params.id },
        {
          $set: {
            status: decision,
            decidedBy: req.session!.email.toLowerCase(),
            decidedAt: new Date(),
            decisionNote: String(note || '').trim().slice(0, 300)
          }
        }
      );
      const user = await db.collection('users').findOne({ email: String(existing.email).toLowerCase() });
      if (user) {
        notifyUser(String(user.id), {
          title: `${existing.type === 'WFH' ? 'WFH' : 'Leave'} request ${decision}`,
          body: `${String(existing.fromDate)}${
            existing.toDate !== existing.fromDate ? ` to ${String(existing.toDate)}` : ''
          } (${String(existing.type)})`,
          data: { screen: 'Leave' }
        }).catch(() => {});
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.delete('/leave-requests/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const db = getDb();
      const existing = await db.collection('leave_requests').findOne({ id: req.params.id });
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Request not found.' });
        return;
      }
      if (session.role !== 'admin') {
        if (String(existing.email).toLowerCase() !== session.email.toLowerCase() || existing.status !== 'pending') {
          res.status(403).json({ ok: false, error: 'You can only cancel your own pending requests.' });
          return;
        }
      }
      await db.collection('leave_requests').deleteOne({ id: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // ---------- Monthly summary ----------
  router.get('/attendance/summary', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const rawMonth = String(req.query.month || '');
      const month = isValidMonth(rawMonth) ? rawMonth : currentIstMonth();
      const email =
        session.role === 'admin'
          ? req.query.email
            ? String(req.query.email).toLowerCase()
            : undefined
          : session.email.toLowerCase();
      const employees = await loadMonthResults(month, email);
      res.json({
        ok: true,
        month,
        label: monthLabel(month),
        employees,
        totals: session.role === 'admin' ? totalsOf(employees) : undefined
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  // ---------- Excel report ----------
  router.post('/attendance/report-link', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const rawMonth = String((req.body as { month?: string }).month || '');
    const month = isValidMonth(rawMonth) ? rawMonth : currentIstMonth();
    const token = randomUUID().replace(/-/g, '');
    reportTokens.set(token, { month, exp: Date.now() + 5 * 60_000 });
    for (const [key, value] of reportTokens) if (value.exp < Date.now()) reportTokens.delete(key);
    res.json({ ok: true, path: `/attendance/report.xlsx?month=${month}&t=${token}` });
  });

  router.get('/attendance/report.csv', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const rawMonth = String(req.query.month || '');
      const month = isValidMonth(rawMonth) ? rawMonth : currentIstMonth();
      const results = await loadMonthResults(month);
      const header = [
        'Employee',
        'Email',
        'Salary',
        'Working days',
        'Present',
        'WFH',
        'Site',
        'External',
        'Extra days',
        'Incomplete',
        'CL',
        'SL',
        'Absent',
        'Late days',
        'Half days',
        'Deduction',
        'OT hours',
        'OT pay',
        'Extra-day pay',
        'Allowances',
        'Payable'
      ];
      const lines = [header.join(',')];
      for (const r of results) {
        lines.push(
          [
            csv(r.name),
            csv(r.email),
            r.monthlySalary,
            r.workingDays,
            r.counts.present,
            r.counts.wfh,
            r.counts.site,
            r.counts.external,
            r.counts.extra,
            r.counts.incomplete,
            r.counts.cl,
            r.counts.sl,
            r.counts.absent,
            r.counts.lateDays,
            r.counts.halfDay,
            r.deduction,
            r.overtimeHours,
            r.overtimePay,
            r.extraDayPay,
            r.allowances,
            r.payable
          ].join(',')
        );
      }
      const body = lines.join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="attendance-salary-${month}.csv"`);
      res.send(body);
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.get('/attendance/report.xlsx', async (req, res: Response) => {
    try {
      const rawMonth = String(req.query.month || '');
      const month = isValidMonth(rawMonth) ? rawMonth : currentIstMonth();
      const token = String(req.query.t || '');
      let allowed = false;
      if (token) {
        const rec = reportTokens.get(token);
        allowed = !!rec && rec.exp > Date.now() && rec.month === month;
      } else {
        const session = await getSession(req);
        allowed = !!session && session.role === 'admin' && session.mfaVerified !== false;
      }
      if (!allowed) {
        res.status(401).json({ ok: false, error: 'Admin access required.' });
        return;
      }
      const file = await buildReport(month);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="attendance-salary-${month}.xlsx"`);
      res.setHeader('Content-Length', String(file.length));
      res.end(file);
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });
}
