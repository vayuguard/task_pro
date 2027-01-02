import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiDownloadAttendanceCsv,
  apiDownloadAttendanceReport,
  apiDownloadSalarySlip,
  apiGetAttendanceSummary,
  type MonthDayDto,
  type MonthResultDto
} from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';

const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

type Incident = {
  date: string;
  name: string;
  email: string;
  status: 'Full Leave' | 'Half Day Leave' | 'Late Arrival' | 'Overtime' | 'Extra Day';
  reason: string;
  impact: string;
  remark: string;
};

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
  const [statusFilter, setStatusFilter] = useState('all');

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

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Attendance, Leave & Late Arrival Log</h2>
        <p className="text-sm text-ink-muted">Incident register and employee attendance summary for the selected month.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3 justify-between">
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
        <label className="block text-xs font-semibold text-ink-muted">
          Search
          <input className="input mt-1.5" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email" />
        </label>
        <label className="block text-xs font-semibold text-ink-muted">
          Status
          <select className="input mt-1.5" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="Full Leave">Full Leave</option>
            <option value="Half Day Leave">Half Day Leave</option>
            <option value="Late Arrival">Late Arrival</option>
            <option value="Overtime">Overtime</option>
            <option value="Extra Day">Extra Day</option>
          </select>
        </label>
        <div className="flex gap-2">
          <Button icon="download" onClick={() => download('xlsx')} loading={downloading}>
            Download Excel
          </Button>
          <Button variant="secondary" onClick={() => download('csv')} loading={downloading}>
            Download CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Panel className="text-center">
          <p className="text-[11px] uppercase font-bold text-ink-muted">Total Incidents</p>
          <p className="text-lg font-bold">{incidents.length}</p>
          <p className="text-[11px] text-ink-faint">Total logged events</p>
        </Panel>
        <Panel className="text-center">
          <p className="text-[11px] uppercase font-bold text-ink-muted">Full Day Leaves</p>
          <p className="text-lg font-bold">{fullDayLeaves}</p>
          <p className="text-[11px] text-ink-faint">Full days absent</p>
        </Panel>
        <Panel className="text-center">
          <p className="text-[11px] uppercase font-bold text-ink-muted">Half-Day Leaves</p>
          <p className="text-lg font-bold">{halfDayLeaves}</p>
          <p className="text-[11px] text-ink-faint">0.5 days absent</p>
        </Panel>
        <Panel className="text-center">
          <p className="text-[11px] uppercase font-bold text-ink-muted">Late Arrivals</p>
          <p className="text-lg font-bold">{lateArrivals}</p>
          <p className="text-[11px] text-ink-faint">Delayed punch-ins</p>
        </Panel>
        <Panel className="text-center">
          <p className="text-[11px] uppercase font-bold text-ink-muted">Employees Impacted</p>
          <p className="text-lg font-bold">{employeesImpacted}</p>
          <p className="text-[11px] text-ink-faint">Staff members affected</p>
        </Panel>
        <Panel className="text-center">
          <p className="text-[11px] uppercase font-bold text-ink-muted">Total Leave Days</p>
          <p className="text-lg font-bold">{totalLeaveDays}</p>
          <p className="text-[11px] text-ink-faint">Effective days lost</p>
        </Panel>
      </div>

      {loading ? (
        <Panel>
          <p className="text-sm text-ink-muted">Loading…</p>
        </Panel>
      ) : (
        <div className="grid xl:grid-cols-2 gap-4">
          <Panel padded={false} className="overflow-hidden">
            <div className="p-4 border-b border-border">
              <h3 className="text-sm font-semibold">Detailed Incident & Attendance Register</h3>
              <p className="text-xs text-ink-muted">Complete chronological log of leave, late coming, overtime, and extra-day events</p>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted">
                    <th className="p-3">Date</th>
                    <th className="p-3">Employee Name</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Reason Category</th>
                    <th className="p-3">Attendance Impact</th>
                    <th className="p-3">Original Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleIncidents.length === 0 ? (
                    <tr>
                      <td className="p-4 text-ink-muted" colSpan={6}>
                        No incidents for this filter.
                      </td>
                    </tr>
                  ) : (
                    visibleIncidents.map((row, i) => (
                      <tr key={`${row.email}-${row.date}-${row.status}-${i}`} className="border-t border-border">
                        <td className="p-3 tabular-nums">{row.date}</td>
                        <td className="p-3 font-medium">{row.name}</td>
                        <td className="p-3">{row.status}</td>
                        <td className="p-3">{row.reason}</td>
                        <td className="p-3">{row.impact}</td>
                        <td className="p-3 text-ink-muted">{row.remark || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel padded={false} className="overflow-hidden">
            <div className="p-4 border-b border-border">
              <h3 className="text-sm font-semibold">Employee Attendance Summary</h3>
              <p className="text-xs text-ink-muted">Aggregated leaves, half-days, late arrivals, overtime, and extra days</p>
            </div>
            <div className="w-full overflow-x-auto">
              <table className="w-full text-sm min-w-[860px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted">
                    <th className="p-3">Employee Name</th>
                    <th className="p-3 text-right">Full Leaves</th>
                    <th className="p-3 text-right">Half Days</th>
                    <th className="p-3 text-right">Late Arrivals</th>
                    <th className="p-3 text-right">Total Days Lost</th>
                    <th className="p-3 text-right">Total Incidents</th>
                    <th className="p-3 text-right">Overtime</th>
                    <th className="p-3 text-right">Extra Days</th>
                    <th className="p-3 text-right">Payable</th>
                    <th className="p-3">Salary slip</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEmployees.map((r) => (
                    <tr key={r.email} className="border-t border-border">
                      <td className="p-3 font-medium">
                        {r.name}
                        <span className="block text-[11px] text-ink-muted font-normal">{r.email}</span>
                      </td>
                      <td className="p-3 text-right tabular-nums">{fullLeaves(r)}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.halfDay}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.lateDays || 0}</td>
                      <td className="p-3 text-right tabular-nums">{daysLost(r)}</td>
                      <td className="p-3 text-right tabular-nums">{incidentsOf(r)}</td>
                      <td className="p-3 text-right tabular-nums">{r.overtimeHours || 0}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.extra || 0}</td>
                      <td className="p-3 text-right tabular-nums font-semibold">{money(r.payable)}</td>
                      <td className="p-3">
                        <Button
                          variant="secondary"
                          className="text-xs"
                          loading={slipEmail === r.email}
                          onClick={() => downloadSlip(r.email)}
                        >
                          Salary slip
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {visibleEmployees.length > 0 && (
                    <tr className="border-t border-border font-semibold">
                      <td className="p-3">Total</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + fullLeaves(r), 0)}</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + r.counts.halfDay, 0)}</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + (r.counts.lateDays || 0), 0)}</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + daysLost(r), 0)}</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + incidentsOf(r), 0)}</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + (r.overtimeHours || 0), 0)}</td>
                      <td className="p-3 text-right tabular-nums">{visibleEmployees.reduce((s, r) => s + (r.counts.extra || 0), 0)}</td>
                      <td className="p-3 text-right tabular-nums">{money(visibleEmployees.reduce((s, r) => s + r.payable, 0))}</td>
                      <td className="p-3" />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
