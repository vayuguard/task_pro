import { Task, EmployeeMetrics, ProgressLog, ProjectHealth, User, TaskStatus } from '../types';
import { AuthSession } from '../auth/auth';

const API = '/api';
export type GeoPoint = { lat: number; lng: number; accuracy?: number; label?: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed: ${res.status}`);
  }
  return data as T;
}

export interface BootstrapData {
  tasks: Task[];
  employees: EmployeeMetrics[];
  progressLogs: ProgressLog[];
  projectsHealth: ProjectHealth[];
  teamMembers: User[];
  channels: { name: string; description: string; unread: boolean }[];
  holidays?: Array<{ id: string; date: string; name: string }>;
}

export interface PerformanceScoreDto {
  formulaVersion: string;
  periodStart: string;
  periodEnd: string;
  userId: string;
  userName: string;
  overall: number | null;
  previousOverall?: number | null;
  delta?: number | null;
  band?: 'elite' | 'strong' | 'solid' | 'developing' | 'at_risk' | 'unscored';
  percentile?: number | null;
  confidence: 'low' | 'medium' | 'high';
  eligibleTasks: number;
  activeWip?: number;
  throughput?: number;
  components: Array<{
    id: string;
    label: string;
    weight: number;
    score: number | null;
    detail: string;
  }>;
  insights?: Array<{
    id: string;
    tone: 'positive' | 'neutral' | 'watch';
    title: string;
    detail: string;
  }>;
  disclaimer: string;
}

export async function apiHealth(): Promise<{ ok: boolean; database: string }> {
  return request('/health');
}

export async function apiLogin(
  email: string,
  password: string,
  location?: GeoPoint
): Promise<{ ok: true; session: AuthSession; mfaRequired: boolean }> {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, location })
  });
}

export async function apiVerifyMfa(
  email: string,
  code: string
): Promise<{ ok: true; session: AuthSession }> {
  return request('/auth/mfa', {
    method: 'POST',
    body: JSON.stringify({ email, code })
  });
}

export async function apiLogout(location?: GeoPoint): Promise<{ ok: true }> {
  return request('/auth/logout', { method: 'POST', body: JSON.stringify({ location }) });
}

export async function apiChangePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true }> {
  return request('/auth/password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword })
  });
}

export async function apiMe(): Promise<{ ok: true; session: AuthSession }> {
  return request('/auth/me');
}

export async function apiBootstrap(): Promise<BootstrapData & { ok: true }> {
  return request('/bootstrap');
}

export async function apiCreateTask(task: Task): Promise<{ ok: true; task: Task }> {
  return request('/tasks', { method: 'POST', body: JSON.stringify(task) });
}

export async function apiUpdateTask(
  task: Task,
  meta?: { estimateReason?: string }
): Promise<{ ok: true; task: Task }> {
  return request(`/tasks/${encodeURIComponent(task.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ ...task, ...meta })
  });
}

export async function apiTransitionTask(
  taskId: string,
  status: TaskStatus,
  expectedVersion?: number
): Promise<{ ok: true; task: Task; affected?: Task[] }> {
  return request(`/tasks/${encodeURIComponent(taskId)}/transition`, {
    method: 'POST',
    body: JSON.stringify({ status, expectedVersion })
  });
}

export async function apiPauseTimer(taskId: string): Promise<{ ok: true; task: Task; affected?: Task[] }> {
  return request(`/tasks/${encodeURIComponent(taskId)}/timer`, {
    method: 'POST',
    body: JSON.stringify({ action: 'pause' })
  });
}

export async function apiResumeTimer(taskId: string): Promise<{ ok: true; task: Task; affected?: Task[] }> {
  return request(`/tasks/${encodeURIComponent(taskId)}/timer`, {
    method: 'POST',
    body: JSON.stringify({ action: 'resume' })
  });
}

export async function apiReviewTask(
  taskId: string,
  outcome: 'accepted' | 'changes_requested'
): Promise<{ ok: true; task: Task; affected?: Task[] }> {
  return request(`/tasks/${encodeURIComponent(taskId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ outcome })
  });
}

export async function apiDeleteTask(taskId: string): Promise<{ ok: true; deleted: string }> {
  return request(`/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
}

export async function apiGetActivity(limit = 80): Promise<{
  ok: true;
  events: Array<{
    id: string;
    kind: 'audit' | 'task';
    action: string;
    actor: string;
    target: string;
    detail: Record<string, unknown>;
    createdAt: string;
  }>;
}> {
  return request(`/activity?limit=${limit}`);
}

export async function apiGetTimesheet(from?: string, to?: string, email?: string): Promise<{
  ok: true;
  from: string;
  to: string;
  rows: Array<{
    date: string;
    email: string;
    name: string;
    hours: number;
    tasks: Array<{ id: string; title: string; hours: number }>;
  }>;
}> {
  const q = new URLSearchParams();
  if (from) q.set('from', from);
  if (to) q.set('to', to);
  if (email) q.set('email', email);
  const suffix = q.toString() ? `?${q}` : '';
  return request(`/timesheet${suffix}`);
}

export async function apiGetNotifications(): Promise<{
  ok: true;
  items: Array<{ id: string; tone: string; title: string; body: string; href: string }>;
}> {
  return request('/notifications');
}

export type ReminderDto = {
  id: string;
  title: string;
  body: string;
  remindAt: string;
  createdAt: string;
  notifiedAt: string | null;
  dismissedAt: string | null;
};

export async function apiListReminders(): Promise<{ ok: true; reminders: ReminderDto[] }> {
  return request('/reminders');
}

export async function apiCreateReminder(input: {
  title: string;
  body?: string;
  remindAt: string;
}): Promise<{ ok: true; reminder: ReminderDto }> {
  return request('/reminders', { method: 'POST', body: JSON.stringify(input) });
}

export async function apiDismissReminder(id: string): Promise<{ ok: true }> {
  return request(`/reminders/${encodeURIComponent(id)}/dismiss`, { method: 'POST', body: '{}' });
}

export async function apiDeleteReminder(id: string): Promise<{ ok: true }> {
  return request(`/reminders/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiListHolidays(): Promise<{
  ok: true;
  holidays: Array<{ id: string; date: string; name: string }>;
}> {
  return request('/holidays');
}

export async function apiCreateHoliday(date: string, name: string): Promise<{
  ok: true;
  holiday: { id: string; date: string; name: string };
}> {
  return request('/holidays', { method: 'POST', body: JSON.stringify({ date, name }) });
}

export async function apiDeleteHoliday(id: string): Promise<{ ok: true }> {
  return request(`/holidays/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiGetLoginLog(limit = 50): Promise<{
  ok: true;
  entries: Array<{
    email: string;
    name: string;
    ip: string;
    enterAt: string;
    enterIp: string;
    enterLocation: GeoPoint | null;
    locationStatus?: string;
    exitAt: string | null;
    exitIp: string;
    exitLocation: GeoPoint | null;
  }>;
}> {
  return request(`/login-log?limit=${limit}`);
}

export async function apiGetAttendance(days = 30): Promise<{
  ok: true;
  days: number;
  rows: Array<{
    id: string;
    date: string;
    email: string;
    name: string;
    loginAt: string | null;
    loginLocation: GeoPoint | null;
    locationStatus: string;
    officeEnterAt: string | null;
    logoutAt: string | null;
    officeLeaveAt: string | null;
    siteVisits?: Array<{ label: string; enterAt: string; leaveAt: string | null }>;
  }>;
}> {
  return request(`/attendance?days=${days}`);
}

export async function apiPresencePing(location: GeoPoint): Promise<{
  ok: true;
  tracked: boolean;
  inside: boolean | null;
  event: 'office_enter' | 'office_leave' | 'site_enter' | 'site_leave' | null;
  place: { id: string; kind: 'office' | 'site'; label: string } | null;
}> {
  return request('/presence', { method: 'POST', body: JSON.stringify({ location }) });
}

export async function apiGetOffice(): Promise<{
  ok: true;
  office: { lat: number; lng: number; radiusM: number; label: string } | null;
}> {
  return request('/office');
}

export async function apiSaveOffice(office: {
  lat: number;
  lng: number;
  radiusM: number;
  label: string;
}): Promise<{ ok: true; office: { lat: number; lng: number; radiusM: number; label: string } }> {
  return request('/office', { method: 'PUT', body: JSON.stringify(office) });
}

export type WorkSiteDto = { id: string; label: string; lat: number; lng: number; radiusM: number };

export async function apiListSites(): Promise<{ ok: true; sites: WorkSiteDto[] }> {
  return request('/sites');
}

export async function apiCreateSite(site: {
  label: string;
  lat: number;
  lng: number;
  radiusM: number;
}): Promise<{ ok: true; site: WorkSiteDto }> {
  return request('/sites', { method: 'POST', body: JSON.stringify(site) });
}

export async function apiDeleteSite(id: string): Promise<{ ok: true }> {
  return request(`/sites/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiGetOfficeLog(limit = 100): Promise<{
  ok: true;
  entries: Array<{
    id: string;
    kind: 'office_enter' | 'office_leave' | 'site_enter' | 'site_leave';
    email: string;
    name: string;
    at: string;
    ip: string;
    location: GeoPoint | null;
    distanceM: number | null;
    officeLabel: string;
  }>;
}> {
  return request(`/office-log?limit=${limit}`);
}

export async function apiGetPerformance(
  period = '30d',
  userId?: string
): Promise<
  | { ok: true; period: string; score: PerformanceScoreDto }
  | { ok: true; period: string; scores: PerformanceScoreDto[] }
> {
  const q = new URLSearchParams({ period });
  if (userId) q.set('userId', userId);
  return request(`/performance?${q}`);
}

export async function apiGetChatMessages(
  channel: string
): Promise<{ ok: true; messages: ChatMessageDto[] }> {
  return request(`/chat/${encodeURIComponent(channel)}`);
}

export interface ChatMessageDto {
  id: string;
  sender: User;
  text: string;
  timestamp: string;
  reactions?: Record<string, string[]>;
  createdAt?: string;
}

export interface ChatChannelDto {
  name: string;
  description: string;
  unread?: boolean;
  messageCount?: number;
  memberEmails?: string[];
}

export async function apiSendChatMessage(
  channel: string,
  sender: User,
  text: string
): Promise<{ ok: true; message: ChatMessageDto }> {
  return request(`/chat/${encodeURIComponent(channel)}`, {
    method: 'POST',
    body: JSON.stringify({ sender, text })
  });
}

export async function apiListChannels(): Promise<{ ok: true; channels: ChatChannelDto[] }> {
  return request('/chat-channels');
}

export async function apiCreateChannel(payload: {
  name: string;
  description?: string;
  memberEmails?: string[];
}): Promise<{ ok: true; channel: ChatChannelDto }> {
  return request('/chat-channels', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiUpdateChannelMembers(
  channel: string,
  memberEmails: string[]
): Promise<{ ok: true; channel: ChatChannelDto }> {
  return request(`/chat-channels/${encodeURIComponent(channel)}/members`, {
    method: 'PUT',
    body: JSON.stringify({ memberEmails })
  });
}

export async function apiRemoveChannelMember(
  channel: string,
  memberEmail: string
): Promise<{ ok: true; channel: ChatChannelDto }> {
  return request(
    `/chat-channels/${encodeURIComponent(channel)}/members/${encodeURIComponent(memberEmail)}`,
    { method: 'DELETE' }
  );
}

export async function apiDeleteChannel(channel: string): Promise<{ ok: true; deleted: string }> {
  return request(`/chat-channels/${encodeURIComponent(channel)}`, {
    method: 'DELETE'
  });
}

export async function apiReactToMessage(
  channel: string,
  messageId: string,
  emoji: string,
  userKey: string
): Promise<{ ok: true; message: ChatMessageDto }> {
  return request(`/chat/${encodeURIComponent(channel)}/${encodeURIComponent(messageId)}/react`, {
    method: 'POST',
    body: JSON.stringify({ emoji, userKey })
  });
}

export async function apiListEmployees(): Promise<{
  ok: true;
  employees: Array<{
    id: string;
    email: string;
    role: string;
    profile: User;
    monthlySalary?: number;
    uiTheme?: string;
    workProfile?: string;
    payroll?: PayrollProfileDto;
  }>;
}> {
  return request('/employees');
}

export type PayrollProfileDto = {
  employeeCode: string;
  designation: string;
  department: string;
  dateOfJoining: string;
  dateOfBirth: string;
  pan: string;
  aadhaar: string;
  uan: string;
  esiNumber: string;
  bankAccount: string;
  ifsc: string;
  basic: number;
  hra: number;
  conveyance: number;
  specialAllowance: number;
  pfApplicable: boolean;
  esiApplicable: boolean;
  tds: number;
  advance: number;
  bonus: number;
  otherDeductions: number;
};

export async function apiCreateEmployee(payload: {
  name: string;
  email: string;
  password: string;
  jobTitle?: string;
  createdBy?: string;
  monthlySalary?: number;
  workProfile?: string;
  uiTheme?: string;
}): Promise<{
  ok: true;
  employee: {
    id: string;
    email: string;
    role: string;
    profile: User;
    workProfile?: string;
    uiTheme?: string;
  };
  emailDelivery: { sent: boolean; mode: 'smtp' | 'console'; preview?: string };
}> {
  return request('/employees', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiUpdatePreferences(payload: {
  uiTheme?: string;
  themeMode?: string;
  workProfile?: string;
}): Promise<{ ok: true; session: AuthSession }> {
  return request('/auth/preferences', {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function apiSetEmployeeTheme(
  employeeId: string,
  payload: { uiTheme?: string; workProfile?: string; themeMode?: string }
): Promise<{ ok: true }> {
  return request(`/employees/${encodeURIComponent(employeeId)}/theme`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export async function apiDeleteEmployee(
  employeeId: string
): Promise<{ ok: true; deleted: string; email: string | null }> {
  return request(`/employees/${encodeURIComponent(employeeId)}`, {
    method: 'DELETE'
  });
}

export interface ScheduleExceptionDto {
  id: string;
  email: string;
  startHour: number;
  endHour: number;
  workDays?: number[];
  timezone?: string;
}

export async function apiListScheduleExceptions(): Promise<{ ok: true; exceptions: ScheduleExceptionDto[] }> {
  return request('/schedule-exceptions');
}

export async function apiCreateScheduleException(payload: {
  email: string;
  startHour: number;
  endHour: number;
}): Promise<{ ok: true; exception: ScheduleExceptionDto }> {
  return request('/schedule-exceptions', { method: 'POST', body: JSON.stringify(payload) });
}

export async function apiDeleteScheduleException(id: string): Promise<{ ok: true }> {
  return request(`/schedule-exceptions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// ---------- Leave / WFH / monthly attendance & salary ----------
export type LeaveType = 'CL' | 'SL' | 'LEAVE' | 'WFH';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface LeaveRequestDto {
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
  decidedAt?: string | null;
  decisionNote?: string;
  createdAt: string;
}

export interface MonthDayDto {
  date: string;
  status: string;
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

export interface MonthResultDto {
  email: string;
  name: string;
  monthlySalary: number;
  month: string;
  workingDays: number;
  counts: {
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
  };
  paidDays: number;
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
  quota: { clAllowed: number; slAllowed: number; clUsed: number; slUsed: number; clLeft: number; slLeft: number };
  days: MonthDayDto[];
}

export async function apiListLeaveRequests(params?: {
  month?: string;
  status?: LeaveStatus;
  email?: string;
}): Promise<{ ok: true; requests: LeaveRequestDto[] }> {
  const qs = new URLSearchParams();
  if (params?.month) qs.set('month', params.month);
  if (params?.status) qs.set('status', params.status);
  if (params?.email) qs.set('email', params.email);
  const q = qs.toString();
  return request(`/leave-requests${q ? `?${q}` : ''}`);
}

export async function apiCreateLeaveRequest(payload: {
  type: LeaveType;
  fromDate: string;
  toDate: string;
  reason?: string;
  email?: string;
}): Promise<{ ok: true; request: LeaveRequestDto; warning?: string }> {
  return request('/leave-requests', { method: 'POST', body: JSON.stringify(payload) });
}

export async function apiDecideLeaveRequest(
  id: string,
  decision: 'approved' | 'rejected',
  note?: string
): Promise<{ ok: true }> {
  return request(`/leave-requests/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, note })
  });
}

export async function apiDeleteLeaveRequest(id: string): Promise<{ ok: true }> {
  return request(`/leave-requests/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiGetAttendanceSummary(
  month?: string,
  email?: string
): Promise<{
  ok: true;
  month: string;
  label: string;
  employees: MonthResultDto[];
  totals?: { salary: number; deduction: number; payable: number; overtimePay?: number; extraDayPay?: number };
}> {
  const qs = new URLSearchParams();
  if (month) qs.set('month', month);
  if (email) qs.set('email', email);
  const q = qs.toString();
  return request(`/attendance/summary${q ? `?${q}` : ''}`);
}

export async function apiSetEmployeeSalary(employeeId: string, monthlySalary: number): Promise<{ ok: true }> {
  return request(`/employees/${encodeURIComponent(employeeId)}/salary`, {
    method: 'PUT',
    body: JSON.stringify({ monthlySalary })
  });
}

export async function apiSetEmployeePayroll(
  employeeId: string,
  payroll: PayrollProfileDto
): Promise<{ ok: true; payroll: PayrollProfileDto; monthlySalary: number }> {
  return request(`/employees/${encodeURIComponent(employeeId)}/payroll`, {
    method: 'PUT',
    body: JSON.stringify(payroll)
  });
}

export async function apiDownloadAttendanceReport(month: string): Promise<void> {
  const res = await fetch(`${API}/attendance/report.xlsx?month=${encodeURIComponent(month)}`, {
    credentials: 'include'
  });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      /* not json */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `attendance-salary-${month}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function apiDownloadSalarySlip(month: string, email: string): Promise<void> {
  const res = await fetch(
    `${API}/attendance/salary-slip.pdf?month=${encodeURIComponent(month)}&email=${encodeURIComponent(email)}`,
    { credentials: 'include' }
  );
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      /* not json */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `salary-slip-${email}-${month}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function apiDownloadAttendanceCsv(month: string): Promise<void> {
  const res = await fetch(`${API}/attendance/report.csv?month=${encodeURIComponent(month)}`, {
    credentials: 'include'
  });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      /* not json */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `attendance-salary-${month}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type TodayAttendance = {
  ok: true;
  day: string;
  expectedType: string;
  expectedLabel: string;
  durationHours: number;
  potentialOtHours: number;
  approvedOtHours: number;
  punch: {
    type: string;
    placeLabel: string;
    entryAt: string;
    exitAt: string | null;
    entryVerified: boolean;
    exitVerified: boolean;
    entryStatus: string;
    exitStatus: string | null;
    incomplete: boolean;
  } | null;
};

export async function apiAttendanceToday(): Promise<TodayAttendance> {
  return request('/attendance/today');
}

export async function apiMarkAttendance(kind: 'entry' | 'exit', location: GeoPoint) {
  return request(`/attendance/${kind}`, { method: 'POST', body: JSON.stringify({ location }) });
}

export type WorkRequestDto = {
  id: string;
  kind: 'site' | 'external' | 'overtime' | 'extra_day' | 'exception';
  email: string;
  name: string;
  fromDate: string;
  toDate: string;
  reason: string;
  placeLabel?: string;
  activityType?: string;
  hours?: number | null;
  status: 'pending' | 'approved' | 'rejected';
  decisionNote?: string;
};

export async function apiListWorkRequests(params?: { status?: string; kind?: string }) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.kind) qs.set('kind', params.kind);
  const q = qs.toString();
  return request<{ ok: true; requests: WorkRequestDto[] }>(`/work-requests${q ? `?${q}` : ''}`);
}

export async function apiCreateWorkRequest(payload: Record<string, unknown>) {
  return request<{ ok: true; request: WorkRequestDto }>('/work-requests', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function apiDecideWorkRequest(id: string, decision: 'approved' | 'rejected', note?: string, hours?: number) {
  return request(`/work-requests/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, note, hours })
  });
}

export async function apiAttendanceOverview() {
  return request<{
    ok: true;
    day: string;
    counts: Record<string, number>;
    employees: Array<{ email: string; name: string; type: string | null; working: boolean; marked: boolean }>;
  }>('/attendance/overview');
}

export async function apiGetPayPolicy() {
  return request<{ ok: true; policy: Record<string, string | number> }>('/pay-policy');
}

export async function apiSavePayPolicy(policy: Record<string, string | number>) {
  return request<{ ok: true; policy: Record<string, string | number> }>('/pay-policy', {
    method: 'PUT',
    body: JSON.stringify(policy)
  });
}

export async function apiCorrectAttendance(payload: {
  email: string;
  day: string;
  entryAt?: string;
  exitAt?: string;
  reason: string;
}) {
  return request('/attendance/correct', { method: 'POST', body: JSON.stringify(payload) });
}
