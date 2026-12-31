import { randomUUID } from 'node:crypto';
import type { Response, Router } from 'express';
import { requireAdmin, requireAuth, type AuthedRequest } from './middleware/auth.ts';
import { getDb } from './db.ts';
import { expandRange, isValidDay, potentialOvertimeHours, weekdayOf } from './attendanceCalc.ts';
import { correctPunch, markEntry, markExit, todayStatus } from './attendancePunch.ts';
import { getPayPolicy, savePayPolicy, type PayPolicy } from './payPolicy.ts';
import { notifyUser } from './push.ts';
import { istDayKey as todayKey } from './istTime.ts';

const KINDS = ['site', 'external', 'overtime', 'extra_day', 'exception'] as const;
type WorkKind = (typeof KINDS)[number];

function strip(doc: Record<string, unknown>) {
  const { _id, ...rest } = doc;
  void _id;
  return rest;
}

async function notifyAdmins(title: string, body: string) {
  const admins = await getDb().collection('users').find({ role: 'admin' }).project({ id: 1 }).toArray();
  await Promise.all(admins.map((a) => notifyUser(String(a.id), { title, body, data: { kind: 'approval' } })));
}

async function audit(action: string, by: string, detail: Record<string, unknown>) {
  await getDb().collection('attendance_audit').insertOne({
    id: `aud-${Date.now()}-${randomUUID().slice(0, 6)}`,
    action,
    by,
    at: new Date(),
    ...detail
  });
  await getDb().collection('audit_events').insertOne({
    actor: { email: by, role: 'admin' },
    action: `attendance.${action}`,
    target: String(detail.email || detail.requestId || ''),
    detail,
    createdAt: new Date()
  });
}

async function potentialOtForRange(email: string, fromDate: string, toDate: string) {
  const punches = await getDb()
    .collection('attendance_punches')
    .find({ email, day: { $gte: fromDate, $lte: toDate } })
    .toArray();
  let hours = 0;
  for (const punch of punches) {
    if (!punch.entryAt || !punch.exitAt) continue;
    hours += potentialOvertimeHours(String(punch.day), new Date(punch.entryAt as Date), new Date(punch.exitAt as Date));
  }
  return Math.round(hours * 100) / 100;
}

async function creditCompLeaveIfNeeded(request: Record<string, unknown>, by: string) {
  const policy = await getPayPolicy();
  if (policy.extraDayMethod !== 'comp_leave') return;
  const requestId = String(request.id || '');
  const existing = await getDb().collection('comp_leave_ledger').findOne({ requestId, kind: 'earn' });
  if (existing) return;
  const days = expandRange(String(request.fromDate), String(request.toDate)).length;
  await getDb().collection('comp_leave_ledger').insertOne({
    id: `clv-${Date.now()}-${randomUUID().slice(0, 6)}`,
    email: String(request.email).toLowerCase(),
    requestId,
    kind: 'earn',
    days,
    reason: 'Extra working day',
    createdBy: by,
    createdAt: new Date()
  });
}

export function registerPayrollRoutes(router: Router) {
  router.get('/attendance/today', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const status = await todayStatus(session.email);
      res.json({ ok: true, ...status });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/attendance/entry', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      if (session.role !== 'employee') {
        res.status(403).json({ ok: false, error: 'Only employees mark attendance.' });
        return;
      }
      const result = await markEntry({
        userId: session.userId,
        email: session.email,
        name: session.profile.name,
        gps: (req.body as { location?: { lat?: number; lng?: number; accuracy?: number } }).location
      });
      if (result.ok === false) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.json({ ok: true, punch: result.punch });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/attendance/exit', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      if (session.role !== 'employee') {
        res.status(403).json({ ok: false, error: 'Only employees mark attendance.' });
        return;
      }
      const result = await markExit({
        userId: session.userId,
        email: session.email,
        name: session.profile.name,
        gps: (req.body as { location?: { lat?: number; lng?: number; accuracy?: number } }).location
      });
      if (result.ok === false) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.json({ ok: true, punch: result.punch });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/attendance/correct', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as { email?: string; day?: string; entryAt?: string; exitAt?: string; reason?: string };
      if (!body.email || !isValidDay(body.day) || !String(body.reason || '').trim()) {
        res.status(400).json({ ok: false, error: 'Employee, date, and reason are required.' });
        return;
      }
      const punch = await correctPunch({
        email: body.email,
        day: body.day!,
        entryAt: body.entryAt,
        exitAt: body.exitAt,
        reason: String(body.reason),
        by: req.session!.email
      });
      res.json({ ok: true, punch });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/pay-policy', requireAuth, requireAdmin, async (_req, res: Response) => {
    try {
      res.json({ ok: true, policy: await getPayPolicy() });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.put('/pay-policy', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const policy = await savePayPolicy(req.body as Partial<PayPolicy>);
      await audit('policy_update', req.session!.email, { policy });
      res.json({ ok: true, policy });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.get('/work-requests', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const query: Record<string, unknown> = {};
      if (session.role !== 'admin') query.email = session.email.toLowerCase();
      else if (req.query.email) query.email = String(req.query.email).toLowerCase();
      if (req.query.status) query.status = String(req.query.status);
      if (req.query.kind) query.kind = String(req.query.kind);
      const docs = await getDb().collection('work_requests').find(query).sort({ createdAt: -1 }).limit(400).toArray();
      res.json({ ok: true, requests: docs.map((d) => strip(d as Record<string, unknown>)) });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/work-requests', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const session = req.session!;
      const body = req.body as {
        kind?: string;
        fromDate?: string;
        toDate?: string;
        reason?: string;
        email?: string;
        placeLabel?: string;
        activityType?: string;
        hours?: number;
      };
      const kind = String(body.kind || '') as WorkKind;
      if (!KINDS.includes(kind)) {
        res.status(400).json({ ok: false, error: 'Unknown request type.' });
        return;
      }
      const isAdmin = session.role === 'admin';
      let email = session.email.toLowerCase();
      if (isAdmin) {
        email = String(body.email || '').toLowerCase();
        if (!email) {
          res.status(400).json({ ok: false, error: 'Choose the employee this is for.' });
          return;
        }
      }
      const fromDate = body.fromDate;
      const toDate = body.toDate || body.fromDate;
      if (!isValidDay(fromDate) || !isValidDay(toDate) || toDate < fromDate) {
        res.status(400).json({ ok: false, error: 'Choose a valid date range.' });
        return;
      }
      const target = await getDb().collection('users').findOne({ email, role: 'employee' });
      if (!target) {
        res.status(404).json({ ok: false, error: 'Employee not found.' });
        return;
      }
      const hours = Number(body.hours);
      if (kind === 'overtime' && (!Number.isFinite(hours) || hours <= 0 || hours > 12)) {
        res.status(400).json({ ok: false, error: 'Overtime hours must be between 0 and 12.' });
        return;
      }
      if (kind === 'overtime') {
        const potential = await potentialOtForRange(email, fromDate, toDate);
        if (potential <= 0) {
          res.status(400).json({ ok: false, error: 'Overtime can be submitted only after a verified exit later than 6:00 PM.' });
          return;
        }
        if (hours > potential + 0.01) {
          res.status(400).json({ ok: false, error: `Overtime cannot exceed the ${potential} hour(s) recorded after 6:00 PM.` });
          return;
        }
      }
      if (kind === 'site' && !String(body.placeLabel || '').trim()) {
        res.status(400).json({ ok: false, error: 'Site or project name is required.' });
        return;
      }
      if (kind === 'external' && (!String(body.placeLabel || '').trim() || !String(body.activityType || '').trim())) {
        res.status(400).json({ ok: false, error: 'External work needs an activity type and location.' });
        return;
      }
      if (kind === 'extra_day') {
        const holidays = new Set(
          (await getDb().collection('holidays').find({}).toArray()).map((h) => String(h.date))
        );
        const working = expandRange(fromDate, toDate).filter((day) => weekdayOf(day) !== 0 && !holidays.has(day));
        if (working.length > 0) {
          res.status(400).json({ ok: false, error: 'Extra working day applies only on a Sunday or holiday.' });
          return;
        }
      }
      const now = new Date();
      const doc = {
        id: `wr-${Date.now()}-${randomUUID().slice(0, 6)}`,
        kind,
        email,
        name: String((target.profile as { name?: string } | undefined)?.name || email),
        fromDate,
        toDate,
        reason: String(body.reason || '').trim().slice(0, 500),
        placeLabel: String(body.placeLabel || '').trim().slice(0, 160),
        activityType: String(body.activityType || '').trim().slice(0, 80),
        hours: kind === 'overtime' ? Math.round(hours * 100) / 100 : null,
        status: isAdmin ? 'approved' : 'pending',
        grantedByAdmin: isAdmin,
        requestedBy: session.email.toLowerCase(),
        createdAt: now,
        ...(isAdmin ? { decidedBy: session.email.toLowerCase(), decidedAt: now } : {})
      };
      await getDb().collection('work_requests').insertOne(doc);
      await audit('request_create', session.email, { requestId: doc.id, kind, email });
      if (isAdmin && kind === 'extra_day') {
        await creditCompLeaveIfNeeded(doc, session.email);
      }
      if (!isAdmin) {
        void notifyAdmins('Attendance request', `${doc.name} requested ${kind.replace('_', ' ')} for ${fromDate}.`).catch(() => {});
      } else {
        void notifyUser(String(target.id), {
          title: 'Request approved',
          body: `Your ${kind.replace('_', ' ')} request for ${fromDate} was approved.`,
          data: { kind }
        }).catch(() => {});
      }
      res.json({ ok: true, request: doc });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/work-requests/:id/decision', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const decision = String((req.body as { decision?: string }).decision || '');
      const note = String((req.body as { note?: string }).note || '').trim().slice(0, 500);
      const hoursRaw = (req.body as { hours?: number }).hours;
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ ok: false, error: 'Decision must be approved or rejected.' });
        return;
      }
      if (decision === 'rejected' && note.length < 2) {
        res.status(400).json({ ok: false, error: 'A rejection comment is required.' });
        return;
      }
      const existing = await getDb().collection('work_requests').findOne({ id: req.params.id });
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Request not found.' });
        return;
      }
      const patch: Record<string, unknown> = {
        status: decision,
        decidedBy: req.session!.email,
        decidedAt: new Date(),
        decisionNote: note
      };
      if (existing.kind === 'overtime' && typeof hoursRaw === 'number' && Number.isFinite(hoursRaw)) {
        if (note.length < 2 && hoursRaw !== existing.hours) {
          res.status(400).json({ ok: false, error: 'Changing approved overtime hours requires a reason.' });
          return;
        }
        const potential = await potentialOtForRange(String(existing.email), String(existing.fromDate), String(existing.toDate));
        if (hoursRaw > potential + 0.01) {
          res.status(400).json({ ok: false, error: `Approved overtime cannot exceed the ${potential} hour(s) recorded after 6:00 PM.` });
          return;
        }
        patch.hours = Math.round(Math.max(0, hoursRaw) * 100) / 100;
      }
      await getDb().collection('work_requests').updateOne({ id: req.params.id }, { $set: patch });
      await audit('request_decision', req.session!.email, { requestId: req.params.id, decision, note });
      if (decision === 'approved' && existing.kind === 'extra_day') {
        await creditCompLeaveIfNeeded({ ...existing, ...patch }, req.session!.email);
      }
      const user = await getDb().collection('users').findOne({ email: existing.email });
      if (user) {
        void notifyUser(String(user.id), {
          title: decision === 'approved' ? 'Request approved' : 'Request rejected',
          body: `${String(existing.kind).replace('_', ' ')} for ${existing.fromDate}: ${decision}${note ? ` — ${note}` : ''}`,
          data: { kind: String(existing.kind) }
        }).catch(() => {});
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.get('/device/notifications', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const docs = await getDb()
        .collection('user_notifications')
        .find({ userId: req.session!.userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray();
      res.json({
        ok: true,
        notifications: docs.map((d) => ({
          id: d.id,
          title: d.title,
          body: d.body,
          data: d.data || {},
          createdAt: d.createdAt,
          readAt: d.readAt || null
        }))
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.get('/attendance/audit', requireAuth, requireAdmin, async (_req, res: Response) => {
    try {
      const docs = await getDb().collection('attendance_audit').find({}).sort({ at: -1 }).limit(200).toArray();
      res.json({ ok: true, entries: docs.map((d) => strip(d as Record<string, unknown>)) });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.get('/payroll/adjustments', requireAuth, requireAdmin, async (req, res: Response) => {
    try {
      const month = String(req.query.month || '');
      const docs = await getDb().collection('payroll_adjustments').find(month ? { month } : {}).sort({ createdAt: -1 }).limit(300).toArray();
      res.json({ ok: true, adjustments: docs.map((d) => strip(d as Record<string, unknown>)) });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.post('/payroll/adjustments', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as { email?: string; month?: string; kind?: string; amount?: number; reason?: string };
      const amount = Number(body.amount);
      if (!body.email || !/^\d{4}-\d{2}$/.test(String(body.month || '')) || !Number.isFinite(amount) || amount === 0) {
        res.status(400).json({ ok: false, error: 'Employee, month, and a non-zero amount are required.' });
        return;
      }
      if (!String(body.reason || '').trim()) {
        res.status(400).json({ ok: false, error: 'A reason is required.' });
        return;
      }
      const kind = body.kind === 'deduction' ? 'deduction' : 'allowance';
      const doc = {
        id: `adj-${Date.now()}-${randomUUID().slice(0, 6)}`,
        email: String(body.email).toLowerCase(),
        month: body.month,
        kind,
        amount: Math.round(Math.abs(amount) * 100) / 100,
        reason: String(body.reason).trim().slice(0, 300),
        createdBy: req.session!.email,
        createdAt: new Date()
      };
      await getDb().collection('payroll_adjustments').insertOne(doc);
      await audit('payroll_adjustment', req.session!.email, doc);
      res.json({ ok: true, adjustment: doc });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

  router.get('/attendance/overview', requireAuth, requireAdmin, async (_req, res: Response) => {
    try {
      const day = todayKey();
      const employees = await getDb().collection('users').find({ role: 'employee' }).project({ email: 1, profile: 1, id: 1 }).toArray();
      const punches = await getDb().collection('attendance_punches').find({ day }).toArray();
      const byEmail = new Map(punches.map((p) => [String(p.email), p]));
      const pending = await getDb().collection('work_requests').countDocuments({ status: 'pending' });
      const pendingLeave = await getDb().collection('leave_requests').countDocuments({ status: 'pending' });
      const rows = employees.map((e) => {
        const email = String(e.email).toLowerCase();
        const punch = byEmail.get(email);
        return {
          email,
          name: String((e.profile as { name?: string } | undefined)?.name || email),
          type: punch?.type || null,
          entryAt: punch?.entryAt || null,
          exitAt: punch?.exitAt || null,
          working: Boolean(punch?.entryAt && !punch?.exitAt),
          marked: Boolean(punch?.entryAt)
        };
      });
      res.json({
        ok: true,
        day,
        employees: rows,
        counts: {
          working: rows.filter((r) => r.working).length,
          office: rows.filter((r) => r.working && r.type === 'office').length,
          remote: rows.filter((r) => r.working && r.type === 'wfh').length,
          site: rows.filter((r) => r.working && r.type === 'site').length,
          external: rows.filter((r) => r.working && r.type === 'external').length,
          unmarked: rows.filter((r) => !r.marked).length,
          pendingRequests: pending,
          pendingLeave
        }
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err) });
    }
  });

}
