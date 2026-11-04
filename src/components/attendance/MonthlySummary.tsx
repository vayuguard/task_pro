import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiDownloadAttendanceReport,
  apiGetAttendanceSummary,
  type MonthResultDto
} from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';

const money = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const STATUS_COLOR: Record<string, string> = {
  present: 'text-success',
  wfh: 'text-accent',
  cl: 'text-accent',
  sl: 'text-accent',
  admin_leave: 'text-accent',
  half_day: 'text-warning',
  unpaid_leave: 'text-danger',
  absent: 'text-danger'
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
  const [open, setOpen] = useState<string | null>(null);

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

  const download = async () => {
    setDownloading(true);
    try {
      await apiDownloadAttendanceReport(month);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Download failed', 'error');
    } finally {
      setDownloading(false);
    }
  };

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
        <Button icon="download" onClick={download} loading={downloading}>
          Download Excel
        </Button>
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
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-ink-muted">No employees yet.</p>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-sm min-w-[920px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-ink-muted">
                  <th className="p-3">Employee</th>
                  <th className="p-3 text-right">Salary</th>
                  <th className="p-3 text-right">Work days</th>
                  <th className="p-3 text-right">Present</th>
                  <th className="p-3 text-right">WFH</th>
                  <th className="p-3 text-right">CL</th>
                  <th className="p-3 text-right">SL</th>
                  <th className="p-3 text-right">Admin leave</th>
                  <th className="p-3 text-right">Unpaid</th>
                  <th className="p-3 text-right">Absent</th>
                  <th className="p-3 text-right">Half</th>
                  <th className="p-3 text-right">Deduction</th>
                  <th className="p-3 text-right">Payable</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.email}>
                    <tr
                      className="border-t border-border cursor-pointer hover:bg-surface-sunken"
                      onClick={() => setOpen(open === r.email ? null : r.email)}
                    >
                      <td className="p-3 font-medium">
                        {r.name}
                        <span className="block text-[11px] text-ink-muted font-normal">{r.email}</span>
                      </td>
                      <td className="p-3 text-right tabular-nums">{money(r.monthlySalary)}</td>
                      <td className="p-3 text-right tabular-nums">{r.workingDays}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.present}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.wfh}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.cl}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.sl}</td>
                      <td className="p-3 text-right tabular-nums">{r.counts.adminLeave}</td>
                      <td className="p-3 text-right tabular-nums text-danger">{r.counts.unpaidLeave}</td>
                      <td className="p-3 text-right tabular-nums text-danger">{r.counts.absent}</td>
                      <td className="p-3 text-right tabular-nums text-warning">{r.counts.halfDay}</td>
                      <td className="p-3 text-right tabular-nums text-danger">{money(r.deduction)}</td>
                      <td className="p-3 text-right tabular-nums font-semibold">{money(r.payable)}</td>
                    </tr>
                    {open === r.email && (
                      <tr className="bg-surface-sunken">
                        <td colSpan={13} className="p-3">
                          <p className="text-xs text-ink-muted mb-2">
                            Per-day salary {money(r.perDaySalary)} · Paid days {r.paidDays} · Deducted days{' '}
                            {r.deductedDays}
                          </p>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 text-xs">
                            {r.days
                              .filter((d) => d.status !== 'not_joined' && d.status !== 'weekly_off')
                              .map((d) => (
                                <div key={d.date} className="flex justify-between gap-2">
                                  <span className="tabular-nums">{d.date.slice(8)}</span>
                                  <span className={`flex-1 ${STATUS_COLOR[d.status] || 'text-ink-muted'}`}>
                                    {d.label}
                                  </span>
                                  <span className="tabular-nums text-ink-muted">{clock(d.loginAt)}</span>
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
