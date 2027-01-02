import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiDownloadAttendanceCsv,
  apiDownloadAttendanceReport,
  apiDownloadSalarySlip,
  apiGetAttendanceSummary,
  type MonthDayDto,
  type MonthResultDto
} from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { formatTimeIST } from '../../utils/time';
import { Button } from '../ui/Button';
import { Panel, Stat } from '../ui/Panel';

const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

type IncidentStatus = 'Full Leave' | 'Half Day Leave' | 'Late Arrival' | 'Overtime' | 'Extra Day';

type Incident = {
  date: string;
  name: string;
  email: string;
  status: IncidentStatus;
  reason: string;
  impact: string;
  remark: string;
};

const STATUS_STYLE: Record<IncidentStatus, { bg: string; fg: string }> = {
  'Full Leave': { bg: 'var(--danger-soft)', fg: 'var(--danger)' },
  'Half Day Leave': { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  'Late Arrival': { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  Overtime: { bg: 'var(--info-soft)', fg: 'var(--info)' },
  'Extra Day': { bg: 'var(--success-soft)', fg: 'var(--success)' }
};

const FILTERS: Array<'all' | IncidentStatus> = ['all', 'Full Leave', 'Half Day Leave', 'Late Arrival', 'Overtime', 'Extra Day'];

function fullLeaves(r: MonthResultDto) {
  return r.counts.cl + r.counts.sl + r.counts.adminLeave + r.counts.unpaidLeave + r.counts.absent;
}

function daysLost(r: MonthResultDto) {
  return fullLeaves(r) + r.counts.halfDay * 0.5;
}

function incidentsOf(r: MonthResultDto) {
  return fullLeaves(r) + r.counts.halfDay + (r.counts.lateDays || 0);
}

function reasonFor(day: MonthDayDto) {
  if (day.status === 'cl') return 'Casual Leave';
  if (day.status === 'sl') return 'Sick Leave';
  if (day.status === 'admin_leave') return 'Admin Leave';
  if (day.status === 'unpaid_leave') return 'Unpaid Leave';
  if (day.status === 'absent') return 'Absent';
  if (day.late) return 'Late Arrival';
  if ((day.approvedOtHours || 0) > 0) return 'Overtime';
  if (day.status === 'extra') return 'Extra Day';
  return day.label;
}

function prettyDate(value: string) {
  const d = new Date(`${value}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function clock(value: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return formatTimeIST(d);
}

function monthLabel(month: string) {
  const d = new Date(`${month}-01T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return month;
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function buildIncidents(rows: MonthResultDto[]): Incident[] {
  const out: Incident[] = [];
  for (const r of rows) {
    const lateDays: string[] = [];
    for (const d of r.days) {
      if (d.status === 'not_joined') continue;
      if (d.status === 'cl' || d.status === 'sl' || d.status === 'admin_leave' || d.status === 'unpaid_leave' || d.status === 'absent') {
        out.push({
          date: d.date,
          name: r.name,
          email: r.email,
          status: 'Full Leave',
          reason: reasonFor(d),
          impact: 'Full Day',
          remark: d.note || d.label
        });
      }
      if (d.late) {
        lateDays.push(d.date);
        out.push({
          date: d.date,
          name: r.name,
          email: r.email,
          status: 'Late Arrival',
          reason: 'Late Arrival',
          impact: 'Delayed',
          remark: d.note || d.label
        });
      }
      if ((d.approvedOtHours || 0) > 0) {
        out.push({
          date: d.date,
          name: r.name,
          email: r.email,
          status: 'Overtime',
          reason: 'Overtime',
          impact: `${d.approvedOtHours} h`,
          remark: d.note || `Approved overtime ${d.approvedOtHours} hours`
        });
      }
      if (d.status === 'extra') {
        out.push({
          date: d.date,
          name: r.name,
          email: r.email,
          status: 'Extra Day',
          reason: 'Extra Day',
          impact: 'Full Day',
          remark: d.note || d.label
        });
      }
    }
    for (let i = 0; i < r.counts.halfDay; i++) {
      const date = lateDays[Math.min(lateDays.length - 1, (i + 1) * 3 - 1)] || `${r.month}-01`;
      out.push({
        date,
        name: r.name,
        email: r.email,
        status: 'Half Day Leave',
        reason: 'Late half-day cut',
        impact: 'Half Day',
        remark: 'Every 3 late arrivals deduct half a day'
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

function StatusPill({ status }: { status: IncidentStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide"
      style={{ backgroundColor: style.bg, color: style.fg }}
    >
      {status}
    </span>
  );
}

function dayTone(day: MonthDayDto) {
  if (day.late) return 'text-warning';
  if (day.status === 'absent' || day.status === 'unpaid_leave') return 'text-danger';
  if (day.status === 'cl' || day.status === 'sl' || day.status === 'admin_leave') return 'text-accent';
  if (day.status === 'present' || day.status === 'extra') return 'text-success';
  return 'text-ink-muted';
}

export function MonthlySummary() {
  const { toast } = useToast();
  const currentMonth = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7),
    []
  );
  const [month, setMonth] = useState(currentMonth);
  const [rows, setRows] = useState<MonthResultDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [slipEmail, setSlipEmail] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all');
  const [openEmail, setOpenEmail] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiGetAttendanceSummary(month);
      setRows(r.employees);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load attendance', 'error');
    } finally {
      setLoading(false);
    }
  }, [month, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const download = async (kind: 'xlsx' | 'csv') => {
    setDownloading(true);
    try {
      if (kind === 'csv') await apiDownloadAttendanceCsv(month);
      else await apiDownloadAttendanceReport(month);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Download failed', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const downloadSlip = async (email: string) => {
    setSlipEmail(email);
    try {
      await apiDownloadSalarySlip(month, email);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Salary slip download failed', 'error');
    } finally {
      setSlipEmail(null);
    }
  };

  const q = search.trim().toLowerCase();
  const visibleEmployees = useMemo(
    () => rows.filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)),
    [rows, q]
  );
  const incidents = useMemo(() => buildIncidents(visibleEmployees), [visibleEmployees]);
  const visibleIncidents = incidents.filter((row) => statusFilter === 'all' || row.status === statusFilter);

  const fullDayLeaves = incidents.filter((r) => r.status === 'Full Leave').length;
  const halfDayLeaves = incidents.filter((r) => r.status === 'Half Day Leave').length;
  const lateArrivals = incidents.filter((r) => r.status === 'Late Arrival').length;
  const employeesImpacted = new Set(incidents.map((r) => r.email)).size;
  const totalLeaveDays = visibleEmployees.reduce((sum, r) => sum + daysLost(r), 0);
  const payableTotal = visibleEmployees.reduce((sum, r) => sum + (r.payable || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">Monthly log</p>
          <h2 className="text-xl font-semibold text-ink mt-1">Attendance, leave and late arrivals</h2>
          <p className="text-sm text-ink-muted mt-1">
            {monthLabel(month)} · {visibleEmployees.length} people · scan the totals, then open a person for the day-by-day record.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon="download" onClick={() => download('xlsx')} loading={downloading}>
            Download Excel
          </Button>
          <Button variant="secondary" onClick={() => download('csv')} loading={downloading}>
            Download CSV
          </Button>
        </div>
      </div>

      <Panel>
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <label className="block text-xs font-semibold text-ink-muted">
            Month
            <input
              type="month"
              className="input mt-1.5"
              value={month}
              max={currentMonth}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted sm:col-span-1 xl:col-span-2">
            Find employee
            <input
              className="input mt-1.5"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or email"
            />
          </label>
          <div className="flex items-end">
            <p className="text-xs text-ink-muted pb-2">
              Late after 10:15 AM. Every 3 late days deduct half a day.
            </p>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="Incidents" value={incidents.length} hint="Logged events this month" icon="list_alt" />
        <Stat label="Full day leaves" value={fullDayLeaves} hint="CL, SL, unpaid, absent" icon="event_busy" tone="danger" />
        <Stat label="Half days" value={halfDayLeaves} hint="0.5 day each" icon="timelapse" tone="warning" />
        <Stat label="Late arrivals" value={lateArrivals} hint="Punch at or after 10:15" icon="schedule" tone="warning" />
        <Stat label="People impacted" value={employeesImpacted} hint="Staff with any incident" icon="groups" tone="accent" />
        <Stat label="Days lost" value={totalLeaveDays} hint="Full leaves + half days" icon="remove_circle" tone="danger" decimals={1} />
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => {
          const active = statusFilter === filter;
          const count = filter === 'all' ? incidents.length : incidents.filter((row) => row.status === filter).length;
          return (
            <button
              key={filter}
              type="button"
              className={`btn ${active ? 'btn-primary' : 'btn-secondary'} text-xs`}
              onClick={() => setStatusFilter(filter)}
            >
              {filter === 'all' ? 'All events' : filter}
              <span className="ml-1 opacity-80">{count}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <Panel>
          <p className="text-sm text-ink-muted">Loading attendance log…</p>
        </Panel>
      ) : (
        <>
          <Panel padded={false} className="overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-border flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">1. Incident register</h3>
                <p className="text-xs text-ink-muted mt-0.5">One row per leave, late arrival, overtime, or extra day. Read top to bottom by date.</p>
              </div>
              <p className="text-xs text-ink-faint">{visibleIncidents.length} shown</p>
            </div>
            {visibleIncidents.length === 0 ? (
              <p className="p-5 text-sm text-ink-muted">No incidents for this filter.</p>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-sm min-w-[760px]">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted bg-surface-sunken/60">
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">What happened</th>
                      <th className="px-4 py-3">Impact</th>
                      <th className="px-4 py-3">Remark</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleIncidents.map((row, i) => (
                      <tr key={`${row.email}-${row.date}-${row.status}-${i}`} className="border-t border-border align-top">
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap">{prettyDate(row.date)}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-ink">{row.name}</p>
                          <p className="text-[11px] text-ink-muted">{row.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill status={row.status} />
                          <p className="text-xs text-ink-muted mt-1">{row.reason}</p>
                        </td>
                        <td className="px-4 py-3 font-medium">{row.impact}</td>
                        <td className="px-4 py-3 text-ink-muted">{row.remark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel padded={false} className="overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-border flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">2. Employee summary</h3>
                <p className="text-xs text-ink-muted mt-0.5">Totals for the month. Open a row to see each working day, punch times, and notes.</p>
              </div>
              <p className="text-xs text-ink-muted">Payable total {money(payableTotal)}</p>
            </div>
            {visibleEmployees.length === 0 ? (
              <p className="p-5 text-sm text-ink-muted">No employees match this search.</p>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-sm min-w-[920px]">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted bg-surface-sunken/60">
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3 text-right">Present</th>
                      <th className="px-4 py-3 text-right">Full leaves</th>
                      <th className="px-4 py-3 text-right">Half days</th>
                      <th className="px-4 py-3 text-right">Late</th>
                      <th className="px-4 py-3 text-right">Days lost</th>
                      <th className="px-4 py-3 text-right">Overtime</th>
                      <th className="px-4 py-3 text-right">Payable</th>
                      <th className="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEmployees.map((r) => {
                      const open = openEmail === r.email;
                      return (
                        <Fragment key={r.email}>
                          <tr className="border-t border-border">
                            <td className="px-4 py-3">
                              <p className="font-medium text-ink">{r.name}</p>
                              <p className="text-[11px] text-ink-muted">{r.email}</p>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">{r.counts.present}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{fullLeaves(r)}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{r.counts.halfDay}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{r.counts.lateDays || 0}</td>
                            <td className="px-4 py-3 text-right tabular-nums font-medium">{daysLost(r)}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{(r.overtimeHours || 0).toFixed(1)} h</td>
                            <td className="px-4 py-3 text-right tabular-nums font-semibold">{money(r.payable)}</td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setOpenEmail(open ? null : r.email)}
                                >
                                  {open ? 'Hide days' : 'View days'}
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  loading={slipEmail === r.email}
                                  onClick={() => downloadSlip(r.email)}
                                >
                                  Salary slip
                                </Button>
                              </div>
                            </td>
                          </tr>
                          {open && (
                            <tr className="border-t border-border bg-surface-sunken/40">
                              <td colSpan={9} className="px-4 py-4">
                                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                                  <div>
                                    <p className="text-[11px] uppercase font-bold text-ink-muted">Working days</p>
                                    <p className="text-sm font-semibold">{r.workingDays}</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] uppercase font-bold text-ink-muted">Hours worked</p>
                                    <p className="text-sm font-semibold">{(r.workingHours || 0).toFixed(1)} h</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] uppercase font-bold text-ink-muted">Paid / deducted</p>
                                    <p className="text-sm font-semibold">{r.paidDays} paid · {r.deductedDays} deducted</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] uppercase font-bold text-ink-muted">Leave quota left</p>
                                    <p className="text-sm font-semibold">CL {r.quota.clLeft} · SL {r.quota.slLeft}</p>
                                  </div>
                                </div>
                                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2">
                                  {r.days
                                    .filter((d) => d.status !== 'not_joined')
                                    .map((d) => (
                                      <div key={d.date} className="rounded-xl border border-border bg-surface-raised px-3 py-2">
                                        <div className="flex items-start justify-between gap-2">
                                          <p className="text-xs font-semibold tabular-nums">{prettyDate(d.date)}</p>
                                          <p className={`text-[11px] font-bold ${dayTone(d)}`}>
                                            {d.label}
                                            {d.late ? ' · Late' : ''}
                                          </p>
                                        </div>
                                        <p className="text-[11px] text-ink-muted mt-1">
                                          In {clock(d.loginAt)} · Out {clock(d.logoutAt)}
                                          {d.durationHours != null ? ` · ${d.durationHours.toFixed(1)} h` : ''}
                                        </p>
                                        {d.note && <p className="text-[11px] text-ink-faint mt-1">{d.note}</p>}
                                      </div>
                                    ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                    <tr className="border-t border-border font-semibold bg-surface-sunken/50">
                      <td className="px-4 py-3">Total</td>
                      <td className="px-4 py-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + r.counts.present, 0)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + fullLeaves(r), 0)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + r.counts.halfDay, 0)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + (r.counts.lateDays || 0), 0)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + daysLost(r), 0)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {visibleEmployees.reduce((s, r) => s + (r.overtimeHours || 0), 0).toFixed(1)} h
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{money(payableTotal)}</td>
                      <td className="px-4 py-3 text-xs text-ink-muted font-normal">
                        {visibleEmployees.reduce((s, r) => s + incidentsOf(r), 0)} incidents
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
