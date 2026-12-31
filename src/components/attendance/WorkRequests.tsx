import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  apiCreateWorkRequest,
  apiDecideWorkRequest,
  apiListEmployees,
  apiListWorkRequests,
  type WorkRequestDto
} from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Panel, SectionTitle } from '../ui/Panel';

const KIND_LABEL: Record<WorkRequestDto['kind'], string> = {
  site: 'Site / field work',
  external: 'Official external work',
  overtime: 'Overtime',
  extra_day: 'Extra working day',
  exception: 'Attendance exception'
};

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-warning-soft text-warning',
  approved: 'bg-success-soft text-success',
  rejected: 'bg-danger-soft text-danger'
};

function todayIst() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export function WorkRequestsPanel() {
  const { session } = useAuth();
  const { toast } = useToast();
  const isAdmin = session?.role === 'admin';
  const today = todayIst();
  const [rows, setRows] = useState<WorkRequestDto[]>([]);
  const [employees, setEmployees] = useState<Array<{ email: string; name: string }>>([]);
  const [kind, setKind] = useState<WorkRequestDto['kind']>('site');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [reason, setReason] = useState('');
  const [placeLabel, setPlaceLabel] = useState('');
  const [activityType, setActivityType] = useState('');
  const [hours, setHours] = useState('1');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await apiListWorkRequests();
    setRows(res.requests);
  }, []);

  useEffect(() => {
    load().catch((err) => toast(err instanceof Error ? err.message : 'Could not load requests', 'error'));
  }, [load, toast]);

  useEffect(() => {
    if (!isAdmin) return;
    apiListEmployees()
      .then((r) => setEmployees(r.employees.map((e) => ({ email: e.email, name: e.profile.name || e.email }))))
      .catch(() => {});
  }, [isAdmin]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiCreateWorkRequest({
        kind,
        fromDate,
        toDate,
        reason,
        placeLabel,
        activityType,
        hours: kind === 'overtime' ? Number(hours) : undefined,
        email: isAdmin ? email : undefined
      });
      toast(isAdmin ? 'Request granted' : 'Request sent to admin', 'success');
      setReason('');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not submit', 'error');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    const note = decision === 'rejected' ? window.prompt('Rejection comment') || '' : '';
    if (decision === 'rejected' && note.trim().length < 2) {
      toast('A rejection comment is required', 'error');
      return;
    }
    try {
      await apiDecideWorkRequest(id, decision, note);
      toast(decision === 'approved' ? 'Approved' : 'Rejected', 'success');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const pending = rows.filter((r) => r.status === 'pending');
  const history = rows.filter((r) => r.status !== 'pending');

  return (
    <>
      <Panel>
        <SectionTitle title={isAdmin ? 'Grant site, overtime, or extra day' : 'Site, overtime, and extra-day requests'} icon="assignment" />
        <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
          {isAdmin && (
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
          )}
          <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
            Type
            <select className="input mt-1.5" value={kind} onChange={(e) => setKind(e.target.value as WorkRequestDto['kind'])}>
              {Object.entries(KIND_LABEL).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            From
            <input type="date" className="input mt-1.5" value={fromDate} onChange={(e) => setFromDate(e.target.value)} required />
          </label>
          <label className="block text-xs font-semibold text-ink-muted">
            To
            <input type="date" className="input mt-1.5" value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} required />
          </label>
          {(kind === 'site' || kind === 'external') && (
            <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
              Site / location
              <input className="input mt-1.5" value={placeLabel} onChange={(e) => setPlaceLabel(e.target.value)} required />
            </label>
          )}
          {kind === 'external' && (
            <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
              Activity type
              <input className="input mt-1.5" value={activityType} onChange={(e) => setActivityType(e.target.value)} required />
            </label>
          )}
          {kind === 'overtime' && (
            <label className="block text-xs font-semibold text-ink-muted">
              Hours
              <input className="input mt-1.5" type="number" min="0.25" max="12" step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
            </label>
          )}
          <label className="block text-xs font-semibold text-ink-muted sm:col-span-2">
            Reason
            <textarea className="input mt-1.5 min-h-[72px]" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy}>
              {isAdmin ? 'Grant' : 'Send request'}
            </Button>
          </div>
        </form>
      </Panel>

      {pending.length > 0 && (
        <Panel>
          <SectionTitle title={isAdmin ? `Pending work requests (${pending.length})` : 'Waiting for approval'} icon="pending_actions" />
          <ul className="divide-y divide-border">
            {pending.map((r) => (
              <li key={r.id} className="py-3 flex flex-wrap items-start justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">
                    {isAdmin && `${r.name} · `}
                    {KIND_LABEL[r.kind]}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {r.fromDate}
                    {r.toDate !== r.fromDate ? ` → ${r.toDate}` : ''}
                    {r.hours ? ` · ${r.hours} h` : ''}
                    {r.placeLabel ? ` · ${r.placeLabel}` : ''}
                  </p>
                  {r.reason && <p className="text-xs text-ink-muted">“{r.reason}”</p>}
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => decide(r.id, 'approved')}>
                      Approve
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => decide(r.id, 'rejected')}>
                      Reject
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel>
        <SectionTitle title="Work request history" icon="history" />
        {history.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing here yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((r) => (
              <li key={r.id} className="py-3 flex justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">
                    {isAdmin && `${r.name} · `}
                    {KIND_LABEL[r.kind]}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {r.fromDate}
                    {r.decisionNote ? ` · ${r.decisionNote}` : ''}
                  </p>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase h-fit ${STATUS_STYLE[r.status]}`}>{r.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
