import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { getDb } from '../db.ts';
import { getSessionIdFromRequest } from './session.ts';

/** Long-lived device credential for office enter/leave only (survives logout / 6PM session wipe). */
export type DeviceTrackToken = {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
  createdAt: Date;
  lastUsedAt: Date;
  revokedAt?: Date | null;
};

export type PresenceActor = {
  userId: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
  /** Session id when signed in; otherwise the track token id. */
  sessionId: string;
};

export async function issueDeviceTrackToken(opts: {
  userId: string;
  email: string;
  name: string;
  role: 'admin' | 'employee';
}): Promise<DeviceTrackToken> {
  const now = new Date();
  const token: DeviceTrackToken = {
    id: `trk_${randomBytes(32).toString('hex')}`,
    userId: opts.userId,
    email: opts.email.toLowerCase(),
    name: opts.name,
    role: opts.role,
    createdAt: now,
    lastUsedAt: now,
    revokedAt: null
  };
  await getDb().collection('device_track_tokens').insertOne(token);
  return token;
}

export async function getDeviceTrackToken(id: string): Promise<DeviceTrackToken | null> {
  if (!id || !id.startsWith('trk_')) return null;
  const doc = await getDb().collection('device_track_tokens').findOne({ id, revokedAt: null });
  if (!doc) return null;
  void getDb()
    .collection('device_track_tokens')
    .updateOne({ id }, { $set: { lastUsedAt: new Date() } })
    .catch(() => {});
  return doc as unknown as DeviceTrackToken;
}

export async function revokeDeviceTrackToken(id: string): Promise<void> {
  if (!id) return;
  await getDb()
    .collection('device_track_tokens')
    .updateOne({ id }, { $set: { revokedAt: new Date() } });
}

/** Resolve a signed-in session OR a device track token for presence/fence APIs. */
export async function resolvePresenceActor(req: Request): Promise<PresenceActor | null> {
  const sid = getSessionIdFromRequest(req);
  if (!sid) return null;

  if (sid.startsWith('trk_')) {
    const track = await getDeviceTrackToken(sid);
    if (!track) return null;
    return {
      userId: track.userId,
      email: track.email,
      name: track.name,
      role: track.role,
      sessionId: track.id
    };
  }

  const doc = await getDb().collection('sessions').findOne({ id: sid });
  if (!doc) return null;
  if (new Date(doc.expiresAt as Date) < new Date()) {
    await getDb().collection('sessions').deleteOne({ id: sid });
    return null;
  }
  const profile = doc.profile as { name: string };
  return {
    userId: String(doc.userId),
    email: String(doc.email).toLowerCase(),
    name: profile?.name || String(doc.email),
    role: doc.role as 'admin' | 'employee',
    sessionId: String(doc.id)
  };
}
