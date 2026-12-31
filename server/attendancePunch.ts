import { randomUUID } from 'node:crypto';
import { getDb } from './db.ts';
import { haversineMeters, withPlaceName, type GeoPoint } from './geo.ts';
import { getIstHour, istDayKey } from './istTime.ts';
import { getOfficeFence } from './office.ts';
import { getPayPolicy } from './payPolicy.ts';
import { listWorkSites } from './sites.ts';
import { notifyUser } from './push.ts';

export type PunchType = 'office' | 'wfh' | 'site' | 'external' | 'extra';

export type GpsInput = { lat?: number; lng?: number; accuracy?: number } | null | undefined;

function readGps(input: GpsInput): { lat: number; lng: number; accuracy?: number } | null {
  if (!input) return null;
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = typeof input.accuracy === 'number' && Number.isFinite(input.accuracy) ? input.accuracy : undefined;
  return { lat, lng, accuracy };
}

async function approvedOn(email: string, day: string, kind: string) {
  return getDb().collection('work_requests').findOne({
    email,
    kind,
    status: 'approved',
    fromDate: { $lte: day },
    toDate: { $gte: day }
  });
}

async function approvedWfh(email: string, day: string) {
  return getDb().collection('leave_requests').findOne({
    email,
    type: 'WFH',
    status: 'approved',
    fromDate: { $lte: day },
    toDate: { $gte: day }
  });
}

async function approvedException(email: string, day: string) {
  return getDb().collection('work_requests').findOne({
    email,
    kind: 'exception',
    status: 'approved',
    fromDate: day,
    toDate: day
  });
}

export async function resolvePunchType(email: string, day: string): Promise<{ type: PunchType; label: string; requestId?: string }> {
  const extra = await approvedOn(email, day, 'extra_day');
  if (extra) return { type: 'extra', label: String(extra.reason || 'Extra working day'), requestId: String(extra.id) };
  const site = await approvedOn(email, day, 'site');
  if (site) return { type: 'site', label: String(site.placeLabel || site.reason || 'Site work'), requestId: String(site.id) };
  const external = await approvedOn(email, day, 'external');
  if (external) {
    return { type: 'external', label: String(external.placeLabel || external.activityType || 'External work'), requestId: String(external.id) };
  }
  const wfh = await approvedWfh(email, day);
  if (wfh) return { type: 'wfh', label: 'Work from home', requestId: String(wfh.id) };
  return { type: 'office', label: 'Office' };
}

function siteMatches(label: string, approved: string) {
  const a = label.trim().toLowerCase();
  const b = approved.trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

async function verifyLocation(
  type: PunchType,
  point: { lat: number; lng: number; accuracy?: number },
  accuracyLimit: number,
  approvedPlace?: string
): Promise<{ verified: boolean; status: string; distanceM: number | null; placeLabel: string }> {
  if (typeof point.accuracy === 'number' && point.accuracy > accuracyLimit) {
    return { verified: false, status: 'poor_accuracy', distanceM: null, placeLabel: '' };
  }
  if (type === 'wfh' || type === 'external') {
    return { verified: true, status: 'recorded', distanceM: null, placeLabel: type === 'wfh' ? 'Work from home' : 'External work' };
  }
  if (type === 'site') {
    const sites = await listWorkSites();
    const approved = String(approvedPlace || '').trim();
    const candidates = approved ? sites.filter((site) => siteMatches(site.label, approved)) : sites;
    let best: { distanceM: number; label: string; radiusM: number } | null = null;
    for (const site of candidates) {
      const distanceM = Math.round(haversineMeters(point, site));
      if (!best || distanceM < best.distanceM) best = { distanceM, label: site.label, radiusM: site.radiusM };
    }
    if (best && best.distanceM <= best.radiusM) {
      return { verified: true, status: 'verified', distanceM: best.distanceM, placeLabel: best.label };
    }
    return {
      verified: false,
      status: candidates.length ? 'outside_site' : 'site_not_configured',
      distanceM: best?.distanceM ?? null,
      placeLabel: best?.label || approved || 'Site'
    };
  }
  const office = await getOfficeFence();
  if (!office) return { verified: false, status: 'office_not_configured', distanceM: null, placeLabel: 'Office' };
  const distanceM = Math.round(haversineMeters(point, office));
  if (distanceM <= office.radiusM) {
    return { verified: true, status: 'verified', distanceM, placeLabel: office.label };
  }
  return { verified: false, status: 'outside_office', distanceM, placeLabel: office.label };
}

export async function hasOpenPunch(email: string, day = istDayKey()): Promise<boolean> {
  const doc = await getDb().collection('attendance_punches').findOne({ email: email.toLowerCase(), day, exitAt: null });
  return Boolean(doc);
}

export async function employeeMaySignIn(email: string, now = new Date()): Promise<{ ok: boolean; error?: string }> {
  const { hour, minute } = getIstHour(now);
  const mins = hour * 60 + minute;
  if (mins < 8 * 60) return { ok: false, error: 'Login opens at 8:00 AM IST. Please try again then.' };
  if (mins < 18 * 60) return { ok: true };
  if (await hasOpenPunch(email.toLowerCase(), istDayKey(now))) return { ok: true };
  const day = istDayKey(now);
  const extra = await approvedOn(email.toLowerCase(), day, 'extra_day');
  const external = await approvedOn(email.toLowerCase(), day, 'external');
  if (extra || external) return { ok: true };
  return { ok: false, error: 'Login closed after 6:00 PM IST unless you still need to mark exit.' };
}

async function writeAudit(entry: Record<string, unknown>) {
  await getDb().collection('attendance_audit').insertOne({ id: `aud-${Date.now()}-${randomUUID().slice(0, 6)}`, at: new Date(), ...entry });
}

async function syncLoginLog(punch: Record<string, unknown>) {
  const email = String(punch.email);
  const day = String(punch.day);
  const start = new Date(`${day}T00:00:00+05:30`);
  const end = new Date(`${day}T23:59:59+05:30`);
  const existing = await getDb().collection('login_log').findOne({
    email,
    $or: [{ enterAt: { $gte: start, $lte: end } }, { loginAt: { $gte: start, $lte: end } }]
  });
  const patch = {
    email,
    name: punch.name,
    loginAt: punch.entryAt,
    enterAt: punch.entryAt,
    enterLocation: punch.entryLocation,
    locationStatus: punch.entryVerified ? 'recorded' : 'unverified',
    exitAt: punch.exitAt || null,
    exitLocation: punch.exitLocation || null,
    attendanceType: punch.type,
    punchId: punch.id
  };
  if (existing) {
    await getDb().collection('login_log').updateOne({ _id: existing._id }, { $set: patch });
  } else {
    await getDb().collection('login_log').insertOne({ ...patch, ip: 'punch', enterIp: 'punch', sessionId: String(punch.id) });
  }
}

export async function markEntry(opts: {
  userId: string;
  email: string;
  name: string;
  gps: GpsInput;
}): Promise<{ ok: true; punch: Record<string, unknown> } | { ok: false; status: number; error: string; code?: string }> {
  const email = opts.email.toLowerCase();
  const now = new Date();
  const day = istDayKey(now);
  const existing = await getDb().collection('attendance_punches').findOne({ email, day });
  if (existing?.entryAt) {
    return { ok: false, status: 409, error: 'Attendance entry is already marked for today.', code: 'already_entered' };
  }

  const gps = readGps(opts.gps);
  if (!gps) {
    return { ok: false, status: 400, error: 'GPS location is required to mark attendance.', code: 'gps_required' };
  }

  const policy = await getPayPolicy();
  const resolved = await resolvePunchType(email, day);
  const { hour, minute } = getIstHour(now);
  if (hour * 60 + minute >= 18 * 60 && resolved.type !== 'extra' && resolved.type !== 'external') {
    return { ok: false, status: 403, error: 'New attendance entry is closed after 6:00 PM IST.', code: 'after_close' };
  }

  const check = await verifyLocation(resolved.type, gps, policy.gpsAccuracyLimitM, resolved.label);
  const exception = await approvedException(email, day);
  if (!check.verified && !exception) {
    const message =
      check.status === 'poor_accuracy'
        ? 'GPS accuracy is too low to verify attendance. Move to an open area and try again, or request an admin exception.'
        : resolved.type === 'office'
          ? 'You are outside the office location. Office attendance was not marked. Request an admin exception if this is official work.'
          : 'You are outside the approved site location. Attendance was not marked.';
    return { ok: false, status: 403, error: message, code: check.status };
  }

  const location = (await withPlaceName(gps)) || gps;
  const punch = {
    id: `punch-${day}-${email}`,
    email,
    name: opts.name,
    userId: opts.userId,
    day,
    type: resolved.type,
    placeLabel: check.placeLabel || resolved.label,
    requestId: resolved.requestId || null,
    entryAt: now,
    exitAt: null,
    entryLocation: location,
    exitLocation: null,
    entryAccuracy: gps.accuracy ?? null,
    exitAccuracy: null,
    entryVerified: check.verified,
    exitVerified: false,
    entryStatus: check.verified ? check.status : 'exception',
    exitStatus: null,
    exceptionId: exception ? String(exception.id) : null,
    incomplete: true,
    createdAt: now,
    updatedAt: now
  };
  await getDb().collection('attendance_punches').insertOne(punch);
  await syncLoginLog(punch);
  await writeAudit({ action: 'entry', email, day, type: resolved.type, verified: check.verified, by: email });
  return { ok: true, punch };
}

export async function markExit(opts: {
  userId: string;
  email: string;
  name: string;
  gps: GpsInput;
}): Promise<{ ok: true; punch: Record<string, unknown> } | { ok: false; status: number; error: string; code?: string }> {
  const email = opts.email.toLowerCase();
  const now = new Date();
  const day = istDayKey(now);
  const punch = await getDb().collection('attendance_punches').findOne({ email, day });
  if (!punch?.entryAt) return { ok: false, status: 409, error: 'Mark attendance entry before marking exit.', code: 'no_entry' };
  if (punch.exitAt) return { ok: false, status: 409, error: 'Attendance exit is already marked for today.', code: 'already_exited' };

  const gps = readGps(opts.gps);
  if (!gps) return { ok: false, status: 400, error: 'GPS location is required to mark exit.', code: 'gps_required' };

  const policy = await getPayPolicy();
  const type = (punch.type as PunchType) || 'office';
  const check = await verifyLocation(type, gps, policy.gpsAccuracyLimitM, String(punch.placeLabel || ''));
  const exception = await approvedException(email, day);
  if (!check.verified && !exception) {
    return {
      ok: false,
      status: 403,
      error:
        check.status === 'poor_accuracy'
          ? 'GPS accuracy is too low to verify exit. Try again, or request an admin exception.'
          : 'Exit location could not be verified. Exit was not marked.',
      code: check.status
    };
  }

  const location = (await withPlaceName(gps)) || gps;
  const updated = {
    ...punch,
    exitAt: now,
    exitLocation: location,
    exitAccuracy: gps.accuracy ?? null,
    exitVerified: check.verified,
    exitStatus: check.verified ? check.status : 'exception',
    incomplete: false,
    updatedAt: now
  };
  await getDb().collection('attendance_punches').updateOne(
    { email, day },
    {
      $set: {
        exitAt: now,
        exitLocation: location,
        exitAccuracy: gps.accuracy ?? null,
        exitVerified: check.verified,
        exitStatus: check.verified ? check.status : 'exception',
        incomplete: false,
        updatedAt: now
      }
    }
  );
  await syncLoginLog(updated);
  await writeAudit({ action: 'exit', email, day, type, verified: check.verified, by: email });

  const entryAt = new Date(punch.entryAt as Date);
  const close = new Date(`${day}T18:00:00+05:30`);
  if (now.getTime() > close.getTime() && entryAt.getTime() < close.getTime()) {
    const hours = Math.round(((now.getTime() - close.getTime()) / 3_600_000) * 100) / 100;
    void notifyUser(opts.userId, {
      title: 'Potential overtime',
      body: `You worked ${hours} hour(s) after 6:00 PM. Submit overtime for approval if this was official work.`,
      data: { kind: 'overtime', day }
    }).catch(() => {});
  }
  return { ok: true, punch: updated };
}

function hoursBetween(from: Date, to: Date) {
  return Math.round(Math.max(0, (to.getTime() - from.getTime()) / 3_600_000) * 100) / 100;
}

export async function todayStatus(email: string) {
  const day = istDayKey();
  const punch = await getDb().collection('attendance_punches').findOne({ email: email.toLowerCase(), day });
  const resolved = await resolvePunchType(email.toLowerCase(), day);
  const entryAt = punch?.entryAt ? new Date(punch.entryAt as Date) : null;
  const exitAt = punch?.exitAt ? new Date(punch.exitAt as Date) : null;
  const close = new Date(`${day}T18:00:00+05:30`);
  const durationHours = entryAt && exitAt ? hoursBetween(entryAt, exitAt) : entryAt ? hoursBetween(entryAt, new Date()) : 0;
  const potentialOtHours =
    entryAt && (exitAt || new Date()).getTime() > close.getTime()
      ? hoursBetween(new Date(Math.max(entryAt.getTime(), close.getTime())), exitAt || new Date())
      : 0;
  const approvedOt = await getDb().collection('work_requests').findOne({
    email: email.toLowerCase(),
    kind: 'overtime',
    status: 'approved',
    fromDate: { $lte: day },
    toDate: { $gte: day }
  });
  return {
    day,
    expectedType: resolved.type,
    expectedLabel: resolved.label,
    durationHours,
    potentialOtHours,
    approvedOtHours: approvedOt ? Number(approvedOt.hours) || 0 : 0,
    punch: punch
      ? {
          type: punch.type,
          placeLabel: punch.placeLabel,
          entryAt: punch.entryAt,
          exitAt: punch.exitAt || null,
          entryVerified: Boolean(punch.entryVerified),
          exitVerified: Boolean(punch.exitVerified),
          entryStatus: punch.entryStatus,
          exitStatus: punch.exitStatus || null,
          incomplete: Boolean(punch.incomplete),
          entryLocation: punch.entryLocation || null,
          exitLocation: punch.exitLocation || null
        }
      : null
  };
}

export async function correctPunch(opts: {
  email: string;
  day: string;
  entryAt?: string;
  exitAt?: string;
  reason: string;
  by: string;
}) {
  const reason = opts.reason.trim();
  if (reason.length < 3) throw new Error('A correction reason is required.');
  const email = opts.email.toLowerCase();
  const punch = await getDb().collection('attendance_punches').findOne({ email, day: opts.day });
  if (!punch) throw new Error('No attendance punch exists for that day.');
  const patch: Record<string, unknown> = { correctedBy: opts.by, correctionReason: reason, updatedAt: new Date() };
  if (opts.entryAt) {
    const entryAt = new Date(opts.entryAt);
    if (Number.isNaN(entryAt.getTime())) throw new Error('Invalid entry time.');
    patch.entryAt = entryAt;
  }
  if (opts.exitAt) {
    const exitAt = new Date(opts.exitAt);
    if (Number.isNaN(exitAt.getTime())) throw new Error('Invalid exit time.');
    patch.exitAt = exitAt;
    patch.incomplete = false;
  }
  await getDb().collection('attendance_punches').updateOne({ email, day: opts.day }, { $set: patch });
  const updated = await getDb().collection('attendance_punches').findOne({ email, day: opts.day });
  if (updated) await syncLoginLog(updated);
  await writeAudit({ action: 'correction', email, day: opts.day, reason, by: opts.by, patch });
  return updated;
}

export type { GeoPoint };
