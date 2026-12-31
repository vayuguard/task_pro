import { useCallback, useEffect, useState } from 'react';
import {
  apiAttendanceToday,
  apiCreateWorkRequest,
  apiGetAttendanceSummary,
  apiMarkAttendance,
  type GeoPoint,
  type MonthResultDto,
  type TodayAttendance
} from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { Button } from '../ui/Button';
import { Panel, SectionTitle } from '../ui/Panel';

function clock(value: string | null | undefined) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date(value));
}

function readGps(): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This browser cannot read GPS. Enable location and try again.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        }),
      () => reject(new Error('Location permission is required to mark attendance.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  });
}

export function TodayAttendanceCard() {
  const { toast } = useToast();
  const [today, setToday] = useState<TodayAttendance | null>(null);
  const [month, setMonth] = useState<MonthResultDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState('');

  const load = useCallback(async () => {
    const [status, summary] = await Promise.all([apiAttendanceToday(), apiGetAttendanceSummary()]);
    setToday(status);
    setMonth(summary.employees[0] ?? null);
  }, []);

  useEffect(() => {
    load().catch((err) => toast(err instanceof Error ? err.message : 'Could not load attendance', 'error'));
  }, [load, toast]);

  const mark = async (kind: 'entry' | 'exit') => {
    setBusy(true);
    setWarn('');
    try {
      const location = await readGps();
      await apiMarkAttendance(kind, location);
      toast(kind === 'entry' ? 'Entry marked' : 'Exit marked', 'success');
      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not mark attendance';
      setWarn(message);
      toast(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const requestException = async () => {
    try {
      await apiCreateWorkRequest({
        kind: 'exception',
        fromDate: today?.day,
        toDate: today?.day,
        reason: warn || 'GPS or location could not be verified'
      });
      toast('Exception sent to admin', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send exception', 'error');
    }
  };

  if (!today) return null;
  const punch = today.punch;

  return (
    <Panel>
      <SectionTitle title="Today’s attendance" icon="fingerprint" />
      <div className="grid sm:grid-cols-4 gap-3 text-sm">
        <div>
          <p className="text-[11px] uppercase font-bold text-ink-muted">Type</p>
          <p className="font-semibold">{punch?.placeLabel || today.expectedLabel}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase font-bold text-ink-muted">Entry</p>
          <p className="font-semibold tabular-nums">{clock(punch?.entryAt)}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase font-bold text-ink-muted">Exit</p>
          <p className="font-semibold tabular-nums">{clock(punch?.exitAt)}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase font-bold text-ink-muted">Duration</p>
          <p className="font-semibold tabular-nums">{today.durationHours.toFixed(2)} h</p>
        </div>
      </div>
      <p className="text-xs text-ink-muted mt-3">
        GPS {punch ? (punch.entryVerified ? 'verified' : punch.entryStatus) : 'not marked'} · Potential overtime{' '}
        {today.potentialOtHours.toFixed(2)} h · Approved overtime {today.approvedOtHours.toFixed(2)} h
      </p>
      {month && (
        <p className="text-xs text-ink-muted mt-1">
          Extra days {month.counts.extra} · Extra earnings ₹
          {(month.overtimePay + month.extraDayPay + month.allowances).toLocaleString('en-IN')} · Payable ₹
          {month.payable.toLocaleString('en-IN')}
        </p>
      )}
      {warn && (
        <div className="mt-3 text-sm text-warning bg-warning-soft rounded-lg px-3 py-2">
          {warn}{' '}
          <button type="button" className="underline font-semibold" onClick={requestException}>
            Request admin exception
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        <Button onClick={() => mark('entry')} loading={busy} disabled={Boolean(punch?.entryAt)}>
          Mark entry
        </Button>
        <Button variant="secondary" onClick={() => mark('exit')} loading={busy} disabled={!punch?.entryAt || Boolean(punch?.exitAt)}>
          Mark exit
        </Button>
      </div>
    </Panel>
  );
}
