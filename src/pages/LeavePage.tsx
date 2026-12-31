import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  apiCreateLeaveRequest,
  apiDecideLeaveRequest,
  apiDeleteLeaveRequest,
  apiGetAttendanceSummary,
  apiListEmployees,
  apiListLeaveRequests,
  type LeaveRequestDto,
  type LeaveType,
  type MonthResultDto
} from '../api/client';
import { PageHeader, Panel, SectionTitle } from '../components/ui/Panel';
import { WorkRequestsPanel } from '../components/attendance/WorkRequests';
import { PageLoading } from '../components/ui/Skeleton';
import { Button } from '../components/ui/Button';

const TYPE_LABEL: Record<LeaveType, string> = {
  CL: 'Casual leave (CL)',
  SL: 'Sick leave (SL)',
  LEAVE: 'Paid leave (admin)',
  WFH: 'Work from home'
};

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-warning-soft text-warning',
  approved: 'bg-success-soft text-success',
  rejected: 'bg-danger-soft text-danger'
};

function todayIst() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function shiftDay(day: string, delta: number) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

function rangeText(r: LeaveRequestDto) {
  return r.fromDate === r.toDate ? r.fromDate : `${r.fromDate} → ${r.toDate}`;
}

function RequestRow({
  r,
  isAdmin,
  onDecide,
  onDelete
}: {
  key?: string;
  r: LeaveRequestDto;
  isAdmin: boolean;
  onDecide: (id: string, decision: 'approved' | 'rejected') => void;
  onDelete: (id: string) => void;
}) {
  return (
    <li className="py-3 flex flex-wrap items-start justify-between gap-3 text-sm">
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium text-ink">
          {isAdmin && <span>{r.name} · </span>}
          {TYPE_LABEL[r.type]}
        </p>
        <p className="text-xs text-ink-muted tabular-nums">{rangeText(r)}</p>
        {r.reason && <p className="text-xs text-ink-muted break-words">“{r.reason}”</p>}
        {r.grantedByAdmin && <p className="text-[11px] text-accent">Granted by admin · paid, no quota used</p>}
        {r.decisionNote && <p className="text-[11px] text-ink-faint">Note: {r.decisionNote}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${STATUS_STYLE[r.status]}`}>
          {r.status}
        </span>
        {isAdmin && r.status === 'pending' && (
          <>
            <Button size="sm" onClick={() => onDecide(r.id, 'approved')}>
              Approve
            </Button>
            <Button size="sm" variant="danger" onClick={() => onDecide(r.id, 'rejected')}>
              Reject
            </Button>
          </>
        )}
        {(isAdmin || r.status === 'pending') && (
          <Button size="sm" variant="ghost" onClick={() => onDelete(r.id)}>
            {isAdmin ? 'Delete' : 'Cancel'}
          </Button>
        )}
      </div>
    </li>
  );
}

export default function LeavePage() {
  const { session } = useAuth();
  const { toast } = useToast();
  const isAdmin = session?.role === 'admin';
  const today = useMemo(todayIst, []);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<LeaveRequestDto[]>([]);
  const [mine, setMine] = useState<MonthResultDto | null>(null);
  const [employees, setEmployees] = useState<Array<{ email: string; name: string }>>([]);

  const [type, setType] = useState<LeaveType>(isAdmin ? 'LEAVE' : 'CL');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [reason, setReason] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [reqs, summary] = await Promise.all([
        apiListLeaveRequests(isAdmin ? {} : { month }),
        isAdmin ? Promise.resolve(null) : apiGetAttendanceSummary(month)
      ]);
      setRequests(reqs.requests);
      setMine(summary?.employees[0] ?? null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, month, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isAdmin) return;
    apiListEmployees()
      .then((r) =>
        setEmployees(r.employees.map((e) => ({ email: e.email, name: e.profile.name || e.email })))
      )
      .catch(() => {});
  }, [isAdmin]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (isAdmin && !targetEmail) {
      toast('Choose an employee', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiCreateLeaveRequest({
        type,
        fromDate,
        toDate: toDate < fromDate ? fromDate : toDate,
        reason,
        email: isAdmin ? targetEmail : undefined
      });
      toast(isAdmin ? 'Granted and added to attendance' : 'Request sent to admin', 'success', res.warning);
      setReason('');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not submit', 'error');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await apiDecideLeaveRequest(id, decision);
      toast(decision === 'approved' ? 'Approved — attendance updated' : 'Rejected', 'success');
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const remove = async (id: string) => {
    try {
      await apiDeleteLeaveRequest(id);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const history = requests.filter((r) => r.status !== 'pending');
  const typeOptions: LeaveType[] = isAdmin ? ['LEAVE', 'CL', 'SL', 'WFH'] : ['CL', 'SL', 'WFH'];

  if (loading) return <PageLoading />;

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Leave & requests"
        subtitle={
          isAdmin
            ? 'Approve leave, WFH, site, overtime, extra days, and exceptions'
            : 'Request leave, WFH, site work, overtime, or an extra working day · 1 CL + 1 SL per month'
        }
      />

      {!isAdmin && mine && (
        <Panel>
          <SectionTitle
            title="This month"
            icon="calendar_month"
            action={
              <input
                type="month"
                className="input !py-1 text-xs"
                value={month}
                max={today.slice(0, 7)}
                onChange={(e) => e.target.value && setMonth(e.target.value)}
              />
            }
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="panel p-3">
              <p className="text-[11px] text-ink-muted uppercase font-bold">CL left</p>
              <p className="text-xl font-bold">{mine.quota.clLeft}/{mine.quota.clAllowed}</p>
            </div>
            <div className="panel p-3">
              <p className="text-[11px] text-ink-muted uppercase font-bold">SL left</p>
              <p className="text-xl font-bold">{mine.quota.slLeft}/{mine.quota.slAllowed}</p>
            </div>
            <div className="panel p-3">
              <p className="text-[11px] text-ink-muted uppercase font-bold">WFH days</p>
              <p className="text-xl font-bold">{mine.counts.wfh}</p>
            </div>
            <div className="panel p-3">
              <p className="text-[11px] text-ink-muted uppercase font-bold">Late days</p>
              <p className="text-xl font-bold">{mine.counts.lateDays || 0}</p>
            </div>
          </div>
          <p className="text-xs text-ink-muted mt-3">
            Present {mine.counts.present} · Site {mine.counts.site || 0} · External {mine.counts.external || 0} · Extra{' '}
            {mine.counts.extra || 0} · Incomplete {mine.counts.incomplete || 0} · Absent {mine.counts.absent} · Late{' '}
            {mine.counts.lateDays || 0} · Half-day cuts {mine.counts.halfDay} · Unpaid leave {mine.counts.unpaidLeave}
            {mine.monthlySalary > 0 && (
              <>
                {' '}
                · OT ₹{(mine.overtimePay || 0).toLocaleString('en-IN')} · Extra-day ₹
                {(mine.extraDayPay || 0).toLocaleString('en-IN')} · Deduction ₹{mine.deduction.toLocaleString('en-IN')} ·
                Payable ₹{mine.payable.toLocaleString('en-IN')}
              </>
            )}
          </p>
          <p className="text-[11px] text-ink-faint mt-1">
            Entry at or after 10:15 AM is late. Every 3 late days in the month deduct half a day of salary, whether those days are consecutive or not. Leave beyond 1 CL + 1 SL is unpaid.
          </p>
        </Panel>
      )}

      <Panel>
        <SectionTitle title={isAdmin ? 'Grant leave / WFH' : 'New request'} icon="edit_calendar" />
        <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
          {isAdmin && (
            <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
              Employee
              <select
                className="input mt-1.5"
                value={targetEmail}
                onChange={(e) => setTargetEmail(e.target.value)}
                required
              >
                <option value="">Select employee…</option>
                {employees.map((emp) => (
                  <option key={emp.email} value={emp.email}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
            Type
            <select className="input mt-1.5" value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
              {typeOptions.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            From
            <input
              type="date"
              className="input mt-1.5"
              value={fromDate}
              min={isAdmin ? undefined : shiftDay(today, -7)}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (toDate < e.target.value) setToDate(e.target.value);
              }}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            To
            <input
              type="date"
              className="input mt-1.5"
              value={toDate}
              min={fromDate}
              onChange={(e) => setToDate(e.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
            Reason (optional)
            <textarea
              className="input mt-1.5 min-h-[72px]"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {isAdmin && type !== 'WFH' && (
            <p className="text-xs text-ink-muted sm:col-span-2">
              Leave granted by admin is paid — no salary is deducted and it does not use the employee’s CL/SL quota.
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy}>
              {isAdmin ? 'Grant' : 'Send request'}
            </Button>
          </div>
        </form>
      </Panel>

      {pending.length > 0 && (
        <Panel>
          <SectionTitle title={isAdmin ? `Pending approvals (${pending.length})` : 'Waiting for approval'} icon="pending_actions" />
          <ul className="divide-y divide-border">
            {pending.map((r) => (
              <RequestRow key={r.id} r={r} isAdmin={isAdmin} onDecide={decide} onDelete={remove} />
            ))}
          </ul>
        </Panel>
      )}

      <Panel>
        <SectionTitle title={isAdmin ? 'Recent requests & grants' : 'My history'} icon="history" />
        {history.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing here yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((r) => (
              <RequestRow key={r.id} r={r} isAdmin={isAdmin} onDecide={decide} onDelete={remove} />
            ))}
          </ul>
        )}
      </Panel>

      <WorkRequestsPanel />
    </div>
  );
}
