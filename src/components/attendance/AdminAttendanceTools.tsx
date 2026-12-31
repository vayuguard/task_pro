import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  apiAttendanceOverview,
  apiCorrectAttendance,
  apiGetPayPolicy,
  apiListEmployees,
  apiSavePayPolicy
} from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Panel, SectionTitle } from '../ui/Panel';

export function AdminAttendanceTools() {
  const { toast } = useToast();
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [policy, setPolicy] = useState<Record<string, string | number>>({});
  const [employees, setEmployees] = useState<Array<{ email: string; name: string }>>([]);
  const [email, setEmail] = useState('');
  const [day, setDay] = useState('');
  const [entryAt, setEntryAt] = useState('');
  const [exitAt, setExitAt] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    const [overview, pol] = await Promise.all([apiAttendanceOverview(), apiGetPayPolicy()]);
    setCounts(overview.counts);
    setPolicy(pol.policy);
  }, []);

  useEffect(() => {
    load().catch((err) => toast(err instanceof Error ? err.message : 'Could not load overview', 'error'));
    apiListEmployees()
      .then((r) => setEmployees(r.employees.map((e) => ({ email: e.email, name: e.profile.name || e.email }))))
      .catch(() => {});
  }, [load, toast]);

  const savePolicy = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const saved = await apiSavePayPolicy(policy);
      setPolicy(saved.policy);
      toast('Pay policy saved', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save policy', 'error');
    }
  };

  const correct = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiCorrectAttendance({ email, day, entryAt: entryAt || undefined, exitAt: exitAt || undefined, reason });
      toast('Attendance corrected', 'success');
      setReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Correction failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {counts && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Working now', counts.working],
            ['In office', counts.office],
            ['Remote', counts.remote],
            ['On site', counts.site],
            ['External', counts.external],
            ['Not marked', counts.unmarked],
            ['Pending requests', counts.pendingRequests],
            ['Pending leave', counts.pendingLeave]
          ].map(([label, value]) => (
            <div key={String(label)} className="panel p-4 text-center">
              <p className="text-[11px] uppercase font-bold text-ink-muted">{label}</p>
              <p className="text-xl font-bold">{value}</p>
            </div>
          ))}
        </div>
      )}

      <Panel>
        <SectionTitle title="Pay policy" icon="payments" />
        <form onSubmit={savePolicy} className="grid sm:grid-cols-2 gap-3">
          <label className="block text-xs font-semibold text-ink-muted">
            Overtime method
            <select
              className="input mt-1.5"
              value={String(policy.overtimeMethod || 'multiplier_1_5')}
              onChange={(e) => setPolicy({ ...policy, overtimeMethod: e.target.value })}
            >
              <option value="hourly">Hourly</option>
              <option value="multiplier_1_5">1.5x</option>
              <option value="multiplier_2">2x</option>
              <option value="fixed">Fixed amount</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Overtime fixed amount
            <input
              className="input mt-1.5"
              type="number"
              value={Number(policy.overtimeFixedAmount || 0)}
              onChange={(e) => setPolicy({ ...policy, overtimeFixedAmount: Number(e.target.value) })}
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Extra-day method
            <select
              className="input mt-1.5"
              value={String(policy.extraDayMethod || 'daily')}
              onChange={(e) => setPolicy({ ...policy, extraDayMethod: e.target.value })}
            >
              <option value="fixed">Fixed amount</option>
              <option value="daily">Regular daily salary</option>
              <option value="daily_1_5">1.5x daily salary</option>
              <option value="daily_2">2x daily salary</option>
              <option value="comp_leave">Compensatory leave</option>
              <option value="custom">Custom amount</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Extra-day amount
            <input
              className="input mt-1.5"
              type="number"
              value={Number(policy.extraDayCustomAmount || policy.extraDayFixedAmount || 0)}
              onChange={(e) =>
                setPolicy({
                  ...policy,
                  extraDayFixedAmount: Number(e.target.value),
                  extraDayCustomAmount: Number(e.target.value)
                })
              }
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Standard day hours
            <input
              className="input mt-1.5"
              type="number"
              value={Number(policy.standardDayHours || 8)}
              onChange={(e) => setPolicy({ ...policy, standardDayHours: Number(e.target.value) })}
            />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            GPS accuracy limit (m)
            <input
              className="input mt-1.5"
              type="number"
              value={Number(policy.gpsAccuracyLimitM || 150)}
              onChange={(e) => setPolicy({ ...policy, gpsAccuracyLimitM: Number(e.target.value) })}
            />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit">Save policy</Button>
          </div>
        </form>
      </Panel>

      <Panel>
        <SectionTitle title="Correct attendance" icon="edit" />
        <form onSubmit={correct} className="grid sm:grid-cols-2 gap-3">
          <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
            Employee
            <select className="input mt-1.5" value={email} onChange={(e) => setEmail(e.target.value)} required>
              <option value="">Select employee…</option>
              {employees.map((emp) => (
                <option key={emp.email} value={emp.email}>
                  {emp.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Date
            <input type="date" className="input mt-1.5" value={day} onChange={(e) => setDay(e.target.value)} required />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Reason
            <input className="input mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Entry time
            <input type="datetime-local" className="input mt-1.5" value={entryAt} onChange={(e) => setEntryAt(e.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            Exit time
            <input type="datetime-local" className="input mt-1.5" value={exitAt} onChange={(e) => setExitAt(e.target.value)} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit">Save correction</Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
