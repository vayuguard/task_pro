/**
 * Monthly attendance, leave and salary calculations (all dates are IST calendar days, YYYY-MM-DD).
 *
 * Rules:
 *  - Working days = Mon–Sat (or the employee's schedule exception) minus company holidays.
 *  - First entry at/after 10:15 AM IST is late. Every 3 late days in the month deduct 0.5 day salary.
 *    Late days may be consecutive or not. 1–2 late days in a month do not deduct.
 *  - Employee leave quota per month: 1 CL + 1 SL. Extra approved leave days are unpaid (absent).
 *  - Leave granted directly by admin is paid and does not use the employee's quota.
 *  - Work-from-home (approved) counts as a present, fully paid day.
 *  - No login on a working day (and no leave/WFH) => absent (full day deducted).
 *  - Salary per day = monthly salary / working days in the month.
 *  - Explicit punches take precedence. Days before 30 Dec 2026 without a punch fall back to the old login record.
 *  - Payable = base salary + approved overtime + approved extra-day pay + allowances − deductions.
 */
import { getIstHour, istDayKey } from './istTime.ts';
import {
  extraDayAmount,
  overtimeAmount,
  type PayPolicy,
  DEFAULT_PAY_POLICY
} from './payPolicy.ts';

export const HALF_DAY_CUTOFF_MINUTES = 10 * 60 + 15; // 10:15 AM IST
export const LATE_DAYS_PER_HALF_DAY = 3;
export const WORK_END_MINUTES = 18 * 60; // 6:00 PM IST
export const MONTHLY_QUOTA = { CL: 1, SL: 1 } as const;
/** From this IST day, attendance is punch-only. Earlier days keep the login fallback. */
export const PUNCH_ERA_START = '2026-12-30';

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
  | 'site'
  | 'external'
  | 'extra'
  | 'incomplete'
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
  half_day: 'Late arrival',
  wfh: 'Work from home',
  site: 'Site work',
  external: 'External work',
  extra: 'Extra working day',
  incomplete: 'Incomplete (exit missing)',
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
  type?: string | null;
  durationHours?: number;
  potentialOtHours?: number;
  approvedOtHours?: number;
  earlyExit?: boolean;
  incomplete?: boolean;
  late?: boolean;
}

export interface PunchDay {
  type: string;
  entryAt: Date | null;
  exitAt: Date | null;
  entryVerified: boolean;
  exitVerified: boolean;
  incomplete: boolean;
  entryLocation?: string | null;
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
  lateDays: number;
  halfDay: number;
  wfh: number;
  site: number;
  external: number;
  extra: number;
  incomplete: number;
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
  /** Days paid in full, minus 0.5 for every 3 late arrivals. */
  paidDays: number;
  /** Full days lost to absence / unpaid leave plus 0.5 for every 3 late arrivals. */
  deductedDays: number;
  perDaySalary: number;
  deduction: number;
  payable: number;
  overtimeHours: number;
  overtimePay: number;
  extraDayPay: number;
  allowances: number;
  extraDeductions: number;
  potentialOtHours: number;
  workingHours: number;
  compLeaveDays: number;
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
  punches?: Map<string, PunchDay>;
  approvedOvertime?: Array<{ fromDate: string; toDate: string; hours: number }>;
  approvedExtraDays?: Set<string>;
  allowances?: number;
  extraDeductions?: number;
  policy?: PayPolicy;
  compLeaveDays?: number;
}

export function durationHours(entry: Date, exit: Date): number {
  return round2(Math.max(0, (exit.getTime() - entry.getTime()) / 3_600_000));
}

export function potentialOvertimeHours(day: string, entry: Date, exit: Date): number {
  const close = new Date(`${day}T18:00:00+05:30`);
  if (exit.getTime() <= close.getTime()) return 0;
  const start = new Date(Math.max(entry.getTime(), close.getTime()));
  return durationHours(start, exit);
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
    lateDays: 0,
    halfDay: 0,
    wfh: 0,
    site: 0,
    external: 0,
    extra: 0,
    incomplete: 0,
    cl: 0,
    sl: 0,
    adminLeave: 0,
    unpaidLeave: 0,
    absent: 0,
    holidays: 0,
    upcoming: 0
  };
  const days: DayRecord[] = [];
  const punches = input.punches || new Map<string, PunchDay>();
  const extraDays = input.approvedExtraDays || new Set<string>();
  const otByDay = new Map<string, number>();
  for (const ot of input.approvedOvertime || []) {
    for (const day of expandRange(ot.fromDate, ot.toDate)) {
      otByDay.set(day, round2((otByDay.get(day) || 0) + (Number(ot.hours) || 0)));
    }
  }

  let workingHours = 0;
  let potentialOtHours = 0;
  let approvedOtHours = 0;
  let completeExtraDays = 0;

  const lateHalf = (at: Date) => {
    const { hour: h, minute: mi } = getIstHour(at);
    return h * 60 + mi >= HALF_DAY_CUTOFF_MINUTES;
  };

  for (const day of allDays) {
    const act = activity.get(day);
    const punch = punches.get(day);
    let status: DayStatus;
    let note = '';
    let duration = 0;
    let potOt = 0;
    let earlyExit = false;
    let incomplete = false;
    let late = false;
    const approvedOt = otByDay.get(day) || 0;
    approvedOtHours += approvedOt;

    const entryAt = punch?.entryAt || act?.loginAt || null;
    const exitAt = punch?.exitAt || (punch ? null : act?.logoutAt) || null;
    if (entryAt && exitAt) {
      duration = durationHours(new Date(entryAt), new Date(exitAt));
      potOt = potentialOvertimeHours(day, new Date(entryAt), new Date(exitAt));
      workingHours += duration;
      potentialOtHours += potOt;
      const { hour: eh, minute: em } = getIstHour(new Date(exitAt));
      earlyExit = eh * 60 + em < WORK_END_MINUTES;
    }

    const isWorking = working.includes(day);
    const punchMissingExit = Boolean(punch?.entryAt && !punch.exitAt);
    const treatIncomplete =
      punchMissingExit && (day < today || (day === today && nowMinutes >= WORK_END_MINUTES));

    if (employee.joinedDay && day < employee.joinedDay) {
      status = 'not_joined';
    } else if (extraDays.has(day) && !isWorking) {
      if (treatIncomplete) {
        status = 'incomplete';
        counts.incomplete++;
        incomplete = true;
        note = 'Extra day is incomplete until exit is marked or an admin corrects it';
      } else if (punch?.entryAt || (day < PUNCH_ERA_START && act?.loginAt)) {
        status = 'extra';
        counts.extra++;
        completeExtraDays++;
        note = 'Extra working day — paid by extra-day policy, not as a normal present day';
        const extraAt = punch?.entryAt || act?.loginAt;
        if (extraAt && lateHalf(new Date(extraAt))) {
          late = true;
          counts.lateDays++;
          note = 'Extra working day with late entry after 10:15 AM';
        }
      } else if (day > today || (day === today && nowMinutes < WORK_END_MINUTES)) {
        status = 'upcoming';
        counts.upcoming++;
      } else {
        status = holidays.has(day) ? 'holiday' : 'weekly_off';
        if (status === 'holiday') counts.holidays++;
      }
    } else if (holidays.has(day)) {
      status = 'holiday';
      counts.holidays++;
    } else if (!workDays.includes(weekdayOf(day))) {
      status = 'weekly_off';
    } else if (isWorking && byDay.has(day) && byDay.get(day)!.kind !== 'wfh') {
      const alloc = byDay.get(day)!;
      status = alloc.kind;
      if (alloc.kind === 'cl') counts.cl++;
      else if (alloc.kind === 'sl') counts.sl++;
      else if (alloc.kind === 'admin_leave') counts.adminLeave++;
      else if (alloc.kind === 'unpaid_leave') {
        counts.unpaidLeave++;
        note = 'CL/SL quota for this month already used';
      }
    } else if (treatIncomplete) {
      status = 'incomplete';
      counts.incomplete++;
      incomplete = true;
      note = 'Exit is missing. The day stays unpaid until exit is marked or an admin corrects it.';
    } else if (punch?.entryAt) {
      const at = new Date(punch.entryAt);
      late = lateHalf(at);
      if (punch.type === 'wfh' || byDay.get(day)?.kind === 'wfh') {
        status = 'wfh';
        counts.wfh++;
      } else if (punch.type === 'site') {
        status = 'site';
        counts.site++;
      } else if (punch.type === 'external') {
        status = 'external';
        counts.external++;
      } else {
        status = 'present';
        counts.present++;
      }
      if (late) {
        counts.lateDays++;
        const { hour: h, minute: mi } = getIstHour(at);
        note = `Late entry ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} (after 10:15 AM)`;
      } else if (earlyExit) {
        note = 'Left before 6:00 PM';
      }
    } else if (isWorking && byDay.get(day)?.kind === 'wfh' && day < PUNCH_ERA_START) {
      status = 'wfh';
      counts.wfh++;
    } else if (act?.loginAt && day < PUNCH_ERA_START) {
      const at = new Date(act.loginAt);
      status = 'present';
      counts.present++;
      if (lateHalf(at)) {
        late = true;
        counts.lateDays++;
        const { hour: h, minute: mi } = getIstHour(at);
        note = `Late login ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')} (after 10:15 AM)`;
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
      loginAt: iso(entryAt),
      loginLocation: punch?.entryLocation || act?.loginLocation || null,
      officeEnterAt: iso(act?.officeEnterAt),
      officeLeaveAt: iso(act?.officeLeaveAt),
      logoutAt: iso(exitAt),
      note,
      type: punch?.type || (status === 'wfh' ? 'wfh' : null),
      durationHours: duration,
      potentialOtHours: potOt,
      approvedOtHours: approvedOt,
      earlyExit,
      incomplete,
      late
    });
  }

  counts.halfDay = Math.floor(counts.lateDays / LATE_DAYS_PER_HALF_DAY);

  const salary = Math.max(0, Number(employee.monthlySalary) || 0);
  const workingCount = working.length;
  const perDay = workingCount > 0 ? salary / workingCount : 0;
  const deductedDays = counts.absent + counts.unpaidLeave + counts.incomplete + counts.halfDay * 0.5;
  const deduction = round2(Math.min(salary, perDay * deductedDays));
  const paidDays =
    counts.present +
    counts.wfh +
    counts.site +
    counts.external +
    counts.cl +
    counts.sl +
    counts.adminLeave -
    counts.halfDay * 0.5;
  const policy = input.policy || DEFAULT_PAY_POLICY;
  const overtimePay = overtimeAmount(approvedOtHours, salary, workingCount, policy);
  const extraPayEach = extraDayAmount(salary, workingCount, policy);
  const extraDayPay = round2(completeExtraDays * extraPayEach);
  const allowances = round2(Math.max(0, Number(input.allowances) || 0));
  const extraDeductions = round2(Math.max(0, Number(input.extraDeductions) || 0));
  const payable = round2(Math.max(0, salary - deduction + overtimePay + extraDayPay + allowances - extraDeductions));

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
    payable,
    overtimeHours: round2(approvedOtHours),
    overtimePay,
    extraDayPay,
    allowances,
    extraDeductions,
    potentialOtHours: round2(potentialOtHours),
    workingHours: round2(workingHours),
    compLeaveDays: round2(Number(input.compLeaveDays) || 0),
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
