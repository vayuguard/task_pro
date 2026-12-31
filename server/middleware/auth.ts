import type { Request, Response, NextFunction } from 'express';
import { destroySessionById, getSession, touchSession, type ServerSession } from '../auth/session.ts';
import { resolvePresenceActor, type PresenceActor } from '../auth/deviceTrack.ts';
import { isPastWorkHours } from '../istTime.ts';
import { employeeMaySignIn } from '../attendancePunch.ts';

export type AuthedRequest = Request & { session?: ServerSession };
export type PresenceRequest = Request & { presence?: PresenceActor };

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const session = await getSession(req);
  if (!session) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  // After 6:00 PM IST, employees stay signed in only while an attendance record is still open
  // (or they have an approved extra/external day). Admins may stay signed in for ops.
  if (session.role === 'employee' && isPastWorkHours()) {
    const allowed = await employeeMaySignIn(session.email);
    if (!allowed.ok) {
      await destroySessionById(session.id);
      res.status(401).json({
        ok: false,
        error: allowed.error || 'Workday ended at 6:00 PM IST. Mark exit if you are still signed in, or sign in again after 8:00 AM.'
      });
      return;
    }
  }
  if (!session.mfaVerified && session.role === 'admin') {
    res.status(401).json({ ok: false, error: 'MFA verification required.' });
    return;
  }
  req.session = session;
  touchSession(session.id).catch(() => {});
  next();
}

/** Session OR durable device track token — for office enter/leave while signed out. */
export async function requirePresence(req: PresenceRequest, res: Response, next: NextFunction) {
  const actor = await resolvePresenceActor(req);
  if (!actor) {
    res.status(401).json({ ok: false, error: 'Device tracking credential required.' });
    return;
  }
  req.presence = actor;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.session || req.session.role !== 'admin') {
    res.status(403).json({ ok: false, error: 'Admin access required.' });
    return;
  }
  next();
}

export function sessionToClient(session: ServerSession) {
  return {
    userId: session.userId,
    email: session.email,
    role: session.role,
    profile: session.profile,
    mfaVerified: session.mfaVerified,
    loginAt: session.createdAt.toISOString(),
    uiTheme: session.uiTheme || 'admin',
    workProfile: session.workProfile || session.uiTheme || 'admin',
    themeMode: session.themeMode || 'system'
  };
}
