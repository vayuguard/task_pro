import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiDownloadAttendanceCsv,
  apiDownloadAttendanceReport,
  apiDownloadSalarySlip,
  apiGetAttendanceSummary,
  type MonthResultDto
} from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';

const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const STATUS_COLOR: Record<string, string> = {
  present: 'text-success',
  wfh: 'text-accent',
  site: 'text-accent',
  external: 'text-accent',
  extra: 'text-success',
  cl: 'text-accent',
  sl: 'text-accent',
  admin_leave: 'text-accent',
  half_day: 'text-warning',
  unpaid_leave: 'text-danger',
  absent: 'text-danger',
  incomplete: 'text-warning'
};

function clock(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date(value));
}

function fullLeaves(r: MonthResultDto) {
  return r.counts.cl + r.counts.sl + r.counts.adminLeave + r.counts.unpaidLeave + r.counts.absent;
}

function daysLost(r: MonthResultDto) {
  return fullLeaves(r) + r.counts.halfDay * 0.5;
}

function incidents(r: MonthResultDto) {
  return fullLeaves(r) + r.counts.halfDay + (r.counts.lateDays || 0);
}

export function MonthlySummary() {
  const { toast } = useToast();
  const currentMonth = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7),
    []
  );
  const [month, setMonth] = useState(currentMonth);
  const [rows, setRows] = useState<MonthResultDto[]>([]);
  const [totals, setTotals] = useState<{ salary: number; deduction: number; payable: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [slipEmail, setSlipEmail] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sort, setSort] = useState<'name' | 'payable'>('name');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiGetAttendanceSummary(month);
      setRows(r.employees);
      setTotals(r.totals ?? null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not load summary', 'error');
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

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
      .filter((r) => {
        if (typeFilter === 'all') return true;
        if (typeFilter === 'incomplete') return (r.counts.incomplete || 0) > 0;
        if (typeFilter === 'wfh') return r.counts.wfh > 0;
        if (typeFilter === 'site') return (r.counts.site || 0) > 0;
        if (typeFilter === 'external') return (r.counts.external || 0) > 0;
        if (typeFilter === 'extra') return (r.counts.extra || 0) > 0;
        if (typeFilter === 'absent') return r.counts.absent > 0;
        return true;
      })
      .sort((a, b) => (sort === 'payable' ? b.payable - a.payable : a.name.localeCompare(b.name)));
  }, [rows, search, typeFilter, sort]);

  const noSalary = rows.filter((r) => r.monthlySalary <= 0).length;

  return (
    <div className="space-y-4">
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
          Attendance type
          <select className="input mt-1.5" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="wfh">WFH</option>
            <option value="site">Site</option>
            <option value="external">External</option>
            <option value="extra">Extra day</option>
            <option value="incomplete">Incomplete</option>
            <option value="absent">Absent</option>
          </select>
        </label>
        <label className="block text-xs font-semibold text-ink-muted">
          Sort
          <select className="input mt-1.5" value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'payable')}>
            <option value="name">Name</option>
            <option value="payable">Payable</option>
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

      {totals && (
        <div className="grid grid-cols-3 gap-3">
          <Panel className="text-center">
            <p className="text-[11px] uppercase font-bold text-ink-muted">Total salary</p>
            <p className="text-lg font-bold">{money(totals.salary)}</p>
          </Panel>
          <Panel className="text-center">
            <p className="text-[11px] uppercase font-bold text-ink-muted">Deductions</p>
            <p className="text-lg font-bold text-danger">{money(totals.deduction)}</p>
          </Panel>
          <Panel className="text-center">
            <p className="text-[11px] uppercase font-bold text-ink-muted">To pay</p>
            <p className="text-lg font-bold text-success">{money(totals.payable)}</p>
          </Panel>
        </div>
      )}

      {noSalary > 0 && (
        <p className="text-xs text-warning">
          {noSalary} employee{noSalary > 1 ? 's have' : ' has'} no monthly salary set — add it in Settings → Team so
          deductions can be calculated.
        </p>
      )}

      <Panel padded={false} className="overflow-hidden">
        {loading ? (
          <p className="p-4 text-sm text-ink-muted">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="p-4 text-sm text-ink-muted">No employees match this filter.</p>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-sm min-w-[1180px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted">
                  <th className="p-3">Employee name</th>
                  <th className="p-3 text-right">Full leaves</th>
                  <th className="p-3 text-right">Half days</th>
                  <th className="p-3 text-right">Late arrivals</th>
                  <th className="p-3 text-right">Total days lost</th>
                  <th className="p-3 text-right">Total incidents</th>
                  <th className="p-3 text-right">Overtime hours</th>
                  <th className="p-3 text-right">Overtime pay</th>
                  <th className="p-3 text-right">Extra days</th>
                  <th className="p-3 text-right">Extra-day pay</th>
                  <th className="p-3 text-right">Payable salary</th>
                  <th className="p-3">Salary slip</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <Fragment key={r.email}>
                    <tr
                      className="border-t border-border cursor-pointer hover:bg-surface-sunken"
                      onClick={() => setOpen(open === r.email ? null : r.email)}
                    >
                      <td className="p-3 font-medium">
                        {r.name}
                        <span className="block text-[11px] text-ink-muted font-normal">{r.email}</span>
                      </td>
                      <td className="p-3 text-right tabular-nums">{fullLeaves(r)}</td>
                      <td className="p-3 text-right tabular-nums text-warning">{r.counts.halfDay}</td>
                      <td className="p-3 text-right tabular-nums text-warning">{r.counts.lateDays || 0}</td>
                      <td className="p-3 text-right tabular-nums">{daysLost(r)}</td>
                      <td className="p-3 text-right tabular-nums">{incidents(r)}</td>
                      <td className="p-3 text-right tabular-nums">{(r.overtimeHours || 0).toFixed(2)}</td>
                      <td className="p-3 text-right tabular-nums">{money(r.overtimePay || 0)}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.extra || 0}</td>
                      <td className="p-3 text-right tabular-nums">{money(r.extraDayPay || 0)}</td>
                      <td className="p-3 text-right tabular-nums font-semibold">{money(r.payable)}</td>
                      <td className="p-3">
                        <Button
                          variant="secondary"
                          className="text-xs"
                          loading={slipEmail === r.email}
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadSlip(r.email);
                          }}
                        >
                          Salary slip
                        </Button>
                      </td>
                    </tr>
                    {open === r.email && (
                      <tr className="bg-surface-sunken">
                        <td colSpan={12} className="p-3">
                          <p className="text-xs text-ink-muted mb-2">
                            Per-day salary {money(r.perDaySalary)} · Paid days {r.paidDays} · Deducted days {r.deductedDays} ·
                            Hours {(r.workingHours || 0).toFixed(2)} · Potential OT {(r.potentialOtHours || 0).toFixed(2)} ·
                            Approved OT {(r.overtimeHours || 0).toFixed(2)} · Allowances {money(r.allowances || 0)}
                          </p>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 text-xs">
                            {r.days
                              .filter((d) => d.status !== 'not_joined' && d.status !== 'weekly_off')
                              .map((d) => (
                                <div key={d.date} className="flex justify-between gap-2">
                                  <span className="tabular-nums">{d.date.slice(8)}</span>
                                  <span className={`flex-1 ${d.late ? 'text-warning' : STATUS_COLOR[d.status] || 'text-ink-muted'}`}>
                                    {d.label}
                                    {d.late ? ' · Late' : ''}
                                  </span>
                                  <span className="tabular-nums text-ink-muted">
                                    {clock(d.loginAt)}
                                    {d.logoutAt ? ` – ${clock(d.logoutAt)}` : ''}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
