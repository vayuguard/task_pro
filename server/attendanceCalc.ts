/**
 * Monthly attendance, leave and salary calculations (all dates are IST calendar days, YYYY-MM-DD).
 *
 * Rules:
 *  - Working days = Mon–Sat (or the employee's schedule exception) minus company holidays.
 *  - First login of the day at/after 10:15 AM IST => half day (0.5 day salary deducted).
 *  - Employee leave quota per month: 1 CL + 1 SL. Extra approved leave days are unpaid (absent).
 *  - Leave granted directly by admin is paid and does not use the employee's quota.
 *  - Work-from-home (approved) counts as a present, fully paid day.
 *  - No login on a working day (and no leave/WFH) => absent (full day deducted).
 *  - Salary per day = monthly salary / working days in the month.
 */
import { getIstHour, istDayKey } from './istTime.ts';

export const HALF_DAY_CUTOFF_MINUTES = 10 * 60 + 15; // 10:15 AM IST
export const WORK_END_MINUTES = 18 * 60; // 6:00 PM IST
export const MONTHLY_QUOTA = { CL: 1, SL: 1 } as const;

export type LeaveType = 'CL' | 'SL' | 'LEAVE' | 'WFH';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequestDoc {
  id: string;
  email: string;
  name: string;
  type: LeaveType;
  fromDate: string;
  toDate: string;
  reason: string;
  status: LeaveStatus;
  grantedByAdmin: boolean;
  requestedBy: string;
  decidedBy?: string;
  decidedAt?: Date | string | null;
  decisionNote?: string;
  createdAt: Date | string;
}

export type DayStatus =
  | 'present'
  | 'half_day'
  | 'wfh'
  | 'cl'
  | 'sl'
  | 'admin_leave'
  | 'unpaid_leave'
  | 'absent'
  | 'holiday'
  | 'weekly_off'
  | 'upcoming'
  | 'not_joined';

export const DAY_STATUS_LABEL: Record<DayStatus, string> = {
  present: 'Present',
  half_day: 'Half day (late login)',
  wfh: 'Work from home',
  cl: 'Casual leave',
  sl: 'Sick leave',
  admin_leave: 'Leave (admin granted, paid)',
  unpaid_leave: 'Unpaid leave (quota exceeded)',
  absent: 'Absent',
  holiday: 'Holiday',
  weekly_off: 'Weekly off',
  upcoming: 'Upcoming',
  not_joined: 'Before joining'
};

export interface DayRecord {
  date: string;
  status: DayStatus;
  label: string;
  loginAt: string | null;
  loginLocation: string | null;
  officeEnterAt: string | null;
  officeLeaveAt: string | null;
  logoutAt: string | null;
  note: string;
}

export interface DayActivity {
  loginAt: Date | null;
  loginLocation?: string | null;
  officeEnterAt?: Date | null;
  officeLeaveAt?: Date | null;
  logoutAt?: Date | null;
}

export interface MonthCounts {
  present: number;
  halfDay: number;
  wfh: number;
  cl: number;
  sl: number;
  adminLeave: number;
  unpaidLeave: number;
  absent: number;
  holidays: number;
  upcoming: number;
}

export interface MonthResult {
  email: string;
  name: string;
  monthlySalary: number;
  month: string;
  workingDays: number;
  counts: MonthCounts;
  /** Days paid in full (half days count 0.5). */
  paidDays: number;
  /** Full days lost to absence / unpaid leave plus 0.5 per half day. */
  deductedDays: number;
  perDaySalary: number;
  deduction: number;
  payable: number;
  quota: {
    clAllowed: number;
    slAllowed: number;
    clUsed: number;
    slUsed: number;
    clLeft: number;
    slLeft: number;
  };
  days: DayRecord[];
}

export function isValidDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function currentIstMonth(now: Date = new Date()): string {
  return istDayKey(now).slice(0, 7);
}

export function daysOfMonth(month: string): string[] {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

export function weekdayOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function expandRange(from: string, to: string): string[] {
  const out: string[] = [];
  const [y, m, d] = from.split('-').map(Number);
  let cursor = new Date(Date.UTC(y, m - 1, d));
  const [ey, em, ed] = to.split('-').map(Number);
  const end = new Date(Date.UTC(ey, em - 1, ed));
  let guard = 0;
  while (cursor.getTime() <= end.getTime() && guard < 400) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor = new Date(cursor.getTime() + 86_400_000);
    guard++;
  }
  return out;
}

export function workingDaysOfMonth(month: string, holidays: Set<string>, workDays: number[] = [1, 2, 3, 4, 5, 6]) {
  return daysOfMonth(month).filter((day) => workDays.includes(weekdayOf(day)) && !holidays.has(day));
}

type Allocation = 'cl' | 'sl' | 'admin_leave' | 'unpaid_leave' | 'wfh';

/**
 * Decide how each approved leave/WFH day is treated, respecting the monthly CL/SL quota.
 */
export function allocateLeaveDays(
  workingDays: string[],
  approved: LeaveRequestDoc[]
): { byDay: Map<string, { kind: Allocation; requestId: string }>; clUsed: number; slUsed: number } {
  const working = new Set(workingDays);
  const byDay = new Map<string, { kind: Allocation; requestId: string }>();
  const take = (day: string, kind: Allocation, requestId: string) => {
    if (!working.has(day) || byDay.has(day)) return false;
    byDay.set(day, { kind, requestId });
    return true;
  };

  const list = approved.filter((r) => r.status === 'approved');

  // 1. Admin-granted leave (paid, outside quota)
  for (const r of list.filter((x) => x.grantedByAdmin && x.type !== 'WFH')) {
    for (const day of expandRange(r.fromDate, r.toDate)) take(day, 'admin_leave', r.id);
  }
  // 2. Admin-granted WFH
  for (const r of list.filter((x) => x.grantedByAdmin && x.type === 'WFH')) {
    for (const day of expandRange(r.fromDate, r.toDate)) take(day, 'wfh', r.id);
  }

  // 3. Employee leave, earliest dates first, consuming the CL/SL quota
  let clLeft = MONTHLY_QUOTA.CL;
  let slLeft = MONTHLY_QUOTA.SL;
  const employeeLeaveDays: Array<{ day: string; type: LeaveType; id: string }> = [];
  for (const r of list.filter((x) => !x.grantedByAdmin && x.type !== 'WFH')) {
    for (const day of expandRange(r.fromDate, r.toDate)) {
      if (working.has(day) && !byDay.has(day)) employeeLeaveDays.push({ day, type: r.type, id: r.id });
    }
  }
  employeeLeaveDays.sort((a, b) => a.day.localeCompare(b.day));
  let clUsed = 0;
  let slUsed = 0;
  const seen = new Set<string>();
  for (const item of employeeLeaveDays) {
    if (seen.has(item.day)) continue;
    seen.add(item.day);
    let kind: Allocation = 'unpaid_leave';
    if (item.type === 'CL' && clLeft > 0) kind = 'cl';
    else if (item.type === 'SL' && slLeft > 0) kind = 'sl';
    else if (item.type === 'LEAVE') {
      if (clLeft > 0) kind = 'cl';
      else if (slLeft > 0) kind = 'sl';
    }
    if (kind === 'cl') {
      clLeft--;
      clUsed++;
    } else if (kind === 'sl') {
      slLeft--;
      slUsed++;
    }
    take(item.day, kind, item.id);
  }

  // 4. Employee WFH (approved by admin)
  for (const r of list.filter((x) => !x.grantedByAdmin && x.type === 'WFH')) {
    for (const day of expandRange(r.fromDate, r.toDate)) take(day, 'wfh', r.id);
  }

  return { byDay, clUsed, slUsed };
}

function iso(d: Date | null | undefined): string | null {
  return d ? new Date(d).toISOString() : null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface ComputeInput {
  month: string;
  employee: { email: string; name: string; monthlySalary: number; joinedDay?: string | null; workDays?: number[] };
  activity: Map<string, DayActivity>;
  approvedLeaves: LeaveRequestDoc[];
  holidays: Set<string>;
  now?: Date;
}

export function computeEmployeeMonth(input: ComputeInput): MonthResult {
  const { month, employee, activity, holidays } = input;
  const now = input.now ?? new Date();
  const workDays = employee.workDays?.length ? employee.workDays : [1, 2, 3, 4, 5, 6];
  const today = istDayKey(now);
  const { hour, minute } = getIstHour(now);
  const nowMinutes = hour * 60 + minute;

  const allDays = daysOfMonth(month);
  const working = workingDaysOfMonth(month, holidays, workDays);
  const { byDay, clUsed, slUsed } = allocateLeaveDays(working, input.approvedLeaves);

  const counts: MonthCounts = {
    present: 0,
    halfDay: 0,
    wfh: 0,
    cl: 0,
    sl: 0,
    adminLeave: 0,
    unpaidLeave: 0,
    absent: 0,
    holidays: 0,
    upcoming: 0
  };
  const days: DayRecord[] = [];

  for (const day of allDays) {
    const act = activity.get(day);
    let status: DayStatus;
    let note = '';

    const isWorking = working.includes(day);
    if (employee.joinedDay && day < employee.joinedDay) {
      status = 'not_joined';
    } else if (holidays.has(day)) {
      status = 'holiday';
      counts.holidays++;
    } else if (!workDays.includes(weekdayOf(day))) {
      status = 'weekly_off';
    } else if (isWorking && byDay.has(day)) {
      const alloc = byDay.get(day)!;
      status = alloc.kind;
      if (alloc.kind === 'cl') counts.cl++;
      else if (alloc.kind === 'sl') counts.sl++;
      else if (alloc.kind === 'admin_leave') counts.adminLeave++;
      else if (alloc.kind === 'unpaid_leave') {
        counts.unpaidLeave++;
        note = 'CL/SL quota for this month already used';
      } else counts.wfh++;
    } else if (act?.loginAt) {
      const at = new Date(act.loginAt);
      const { hour: h, minute: mi } = getIstHour(at);
      if (h * 60 + mi >= HALF_DAY_CUTOFF_MINUTES) {
        status = 'half_day';
        counts.halfDay++;
        note = `First login ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} (after 10:15 AM)`;
      } else {
        status = 'present';
        counts.present++;
      }
    } else if (day > today || (day === today && nowMinutes < WORK_END_MINUTES)) {
      status = 'upcoming';
      counts.upcoming++;
    } else {
      status = 'absent';
      counts.absent++;
    }

    days.push({
      date: day,
      status,
      label: DAY_STATUS_LABEL[status],
      loginAt: iso(act?.loginAt),
      loginLocation: act?.loginLocation || null,
      officeEnterAt: iso(act?.officeEnterAt),
      officeLeaveAt: iso(act?.officeLeaveAt),
      logoutAt: iso(act?.logoutAt),
      note
    });
  }

  const salary = Math.max(0, Number(employee.monthlySalary) || 0);
  const workingCount = working.length;
  const perDay = workingCount > 0 ? salary / workingCount : 0;
  const deductedDays = counts.absent + counts.unpaidLeave + counts.halfDay * 0.5;
  const deduction = round2(Math.min(salary, perDay * deductedDays));
  const paidDays = counts.present + counts.wfh + counts.cl + counts.sl + counts.adminLeave + counts.halfDay * 0.5;

  return {
    email: employee.email,
    name: employee.name,
    monthlySalary: round2(salary),
    month,
    workingDays: workingCount,
    counts,
    paidDays: round2(paidDays),
    deductedDays: round2(deductedDays),
    perDaySalary: round2(perDay),
    deduction,
    payable: round2(salary - deduction),
    quota: {
      clAllowed: MONTHLY_QUOTA.CL,
      slAllowed: MONTHLY_QUOTA.SL,
      clUsed,
      slUsed,
      clLeft: MONTHLY_QUOTA.CL - clUsed,
      slLeft: MONTHLY_QUOTA.SL - slUsed
    },
    days
  };
}
