import type { ServerSession } from './auth/session.ts';
import type { PresenceActor } from './auth/deviceTrack.ts';
import { getDb } from './db.ts';
import { haversineMeters, withPlaceName } from './geo.ts';
import { notifyUser } from './push.ts';
import { listWorkSites } from './sites.ts';

export type OfficeFence = {
  lat: number;
  lng: number;
  radiusM: number;
  label: string;
};

export type OfficeEventKind = 'office_enter' | 'office_leave' | 'site_enter' | 'site_leave';

export type TrackedPlace = {
  id: string;
  kind: 'office' | 'site';
  label: string;
  lat: number;
  lng: number;
  radiusM: number;
};

const DEFAULT_RADIUS_M = 150;
const MIN_EVENT_GAP_MS = 90_000;

function envNumber(name: string): number | undefined {
  const raw = String(process.env[name] || '').trim();
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function validFence(lat: number, lng: number, radiusM: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    Number.isFinite(radiusM) &&
    radiusM >= 30 &&
    radiusM <= 2000
  );
}

export async function getOfficeFence(): Promise<OfficeFence | null> {
  const doc = await getDb().collection('meta').findOne({ key: 'office' });
  const lat = typeof doc?.lat === 'number' ? doc.lat : envNumber('OFFICE_LAT');
  const lng = typeof doc?.lng === 'number' ? doc.lng : envNumber('OFFICE_LNG');
  const radiusM =
    typeof doc?.radiusM === 'number' ? doc.radiusM : envNumber('OFFICE_RADIUS_M') ?? DEFAULT_RADIUS_M;
  const label =
    (typeof doc?.label === 'string' && doc.label.trim()) ||
    String(process.env.OFFICE_LABEL || '').trim() ||
    'Office';
  if (lat == null || lng == null || !validFence(lat, lng, radiusM)) return null;
  return { lat, lng, radiusM, label };
}

export async function saveOfficeFence(fence: OfficeFence): Promise<OfficeFence> {
  if (!validFence(fence.lat, fence.lng, fence.radiusM)) {
    throw new Error('Office location must include valid coordinates and a radius between 30m and 2000m.');
  }
  const next: OfficeFence = {
    lat: fence.lat,
    lng: fence.lng,
    radiusM: Math.round(fence.radiusM),
    label: fence.label.trim() || 'Office'
  };
  await getDb().collection('meta').updateOne(
    { key: 'office' },
    { $set: { key: 'office', ...next, updatedAt: new Date() } },
    { upsert: true }
  );
  return next;
}

function sideOfFence(distanceM: number, radiusM: number): 'in' | 'out' | 'edge' {
  const buffer = Math.max(40, radiusM * 0.25);
  if (distanceM <= radiusM) return 'in';
  if (distanceM >= radiusM + buffer) return 'out';
  return 'edge';
}

export async function listTrackedPlaces(): Promise<TrackedPlace[]> {
  const places: TrackedPlace[] = [];
  const office = await getOfficeFence();
  if (office) {
    places.push({ id: 'office', kind: 'office', ...office });
  }
  const sites = await listWorkSites();
  for (const site of sites) {
    places.push({ id: site.id, kind: 'site', label: site.label, lat: site.lat, lng: site.lng, radiusM: site.radiusM });
  }
  return places;
}

/** Closest fence the point is inside. Edge of the previous place keeps that place. */
function matchPlace(
  point: { lat: number; lng: number },
  places: TrackedPlace[],
  previousId: string | null
): { place: TrackedPlace | null; distanceM: number | null; heldEdge: boolean } {
  let best: { place: TrackedPlace; distanceM: number } | null = null;
  let edgeHold: TrackedPlace | null = null;
  for (const place of places) {
    const distanceM = Math.round(haversineMeters(point, place));
    const side = sideOfFence(distanceM, place.radiusM);
    if (side === 'in' && (!best || distanceM < best.distanceM)) {
      best = { place, distanceM };
    }
    if (side === 'edge' && place.id === previousId) edgeHold = place;
  }
  if (best) return { place: best.place, distanceM: best.distanceM, heldEdge: false };
  if (edgeHold) {
    return {
      place: edgeHold,
      distanceM: Math.round(haversineMeters(point, edgeHold)),
      heldEdge: true
    };
  }
  const nearest = places
    .map((place) => ({ place, distanceM: Math.round(haversineMeters(point, place)) }))
    .sort((a, b) => a.distanceM - b.distanceM)[0];
  return { place: null, distanceM: nearest?.distanceM ?? null, heldEdge: false };
}

async function writePlaceEvent(opts: {
  userId: string;
  email: string;
  name: string;
  sessionId: string;
  ip: string;
  point: { lat: number; lng: number; label?: string };
  kind: OfficeEventKind;
  place: TrackedPlace | null;
  distanceM: number | null;
}) {
  const at = new Date();
  const label = opts.place?.label || 'Outside';
  await getDb().collection('location_events').insertOne({
    id: `loc-${opts.userId}-${at.getTime()}-${opts.kind}`,
    kind: opts.kind,
    email: opts.email,
    name: opts.name,
    sessionId: opts.sessionId,
    at,
    ip: opts.ip,
    location: opts.point,
    distanceM: opts.distanceM,
    placeId: opts.place?.id || null,
    placeKind: opts.place?.kind || null,
    officeLabel: label,
    placeLabel: label,
    signedIn: !String(opts.sessionId).startsWith('trk_')
  });
  const entered = opts.kind.endsWith('_enter');
  void notifyUser(opts.userId, {
    title: entered ? `Arrived · ${label}` : `Left · ${label}`,
    body: `${entered ? 'Entered' : 'Left'} ${label} · ${at.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
    data: { kind: opts.kind, officeLabel: label }
  }).catch(() => {});
  return at;
}

export async function applyPresenceSample(opts: {
  session: Pick<ServerSession, 'userId' | 'email' | 'id'> & { profile: { name: string } } | PresenceActor;
  location: { lat?: number; lng?: number; accuracy?: number; label?: string; source?: string } | null;
  ip: string;
  emit: boolean;
}): Promise<{
  tracked: boolean;
  inside: boolean | null;
  event: OfficeEventKind | null;
  place: { id: string; kind: 'office' | 'site'; label: string } | null;
}> {
  const places = await listTrackedPlaces();
  if (!places.length) return { tracked: false, inside: null, event: null, place: null };

  const point = await withPlaceName(opts.location);
  if (!point) return { tracked: true, inside: null, event: null, place: null };

  const actor = opts.session as PresenceActor & { profile?: { name: string }; id?: string };
  const userId = actor.userId;
  const email = actor.email.toLowerCase();
  const name = actor.name || actor.profile?.name || email;
  const sessionId = actor.sessionId || actor.id || '';

  const col = getDb().collection('presence_state');
  const prev = await col.findOne({ userId });
  const previousId = typeof prev?.placeId === 'string' ? prev.placeId : prev?.inside === true ? 'office' : null;
  const previousPlace = previousId ? places.find((p) => p.id === previousId) || null : null;
  const matched = matchPlace(point, places, previousId);
  const current = matched.place;

  await col.updateOne(
    { userId },
    {
      $set: {
        userId,
        email,
        name,
        sessionId,
        inside: current?.kind === 'office',
        placeId: current?.id || null,
        placeKind: current?.kind || null,
        placeLabel: current?.label || null,
        lastAt: new Date(),
        lastDistanceM: matched.distanceM,
        lastLocation: point,
        lastIp: opts.ip
      }
    },
    { upsert: true }
  );

  const placeOut = current ? { id: current.id, kind: current.kind, label: current.label } : null;
  if (!opts.emit || matched.heldEdge) {
    return { tracked: true, inside: current?.kind === 'office', event: null, place: placeOut };
  }

  const changed = (previousId || null) !== (current?.id || null);
  const firstSample = prev == null;
  if (!changed && !firstSample) {
    return { tracked: true, inside: Boolean(current), event: null, place: placeOut };
  }
  if (firstSample && !current) {
    return { tracked: true, inside: false, event: null, place: null };
  }

  const lastEventAt = prev?.lastEventAt ? new Date(prev.lastEventAt).getTime() : 0;
  if (previousId && Date.now() - lastEventAt < MIN_EVENT_GAP_MS) {
    return { tracked: true, inside: Boolean(current), event: null, place: placeOut };
  }

  let lastKind: OfficeEventKind | null = null;
  if (previousPlace && previousPlace.id !== current?.id) {
    const leaveKind: OfficeEventKind = previousPlace.kind === 'office' ? 'office_leave' : 'site_leave';
    await writePlaceEvent({
      userId,
      email,
      name,
      sessionId,
      ip: opts.ip,
      point,
      kind: leaveKind,
      place: previousPlace,
      distanceM: matched.distanceM
    });
    lastKind = leaveKind;
  }
  if (current && current.id !== previousId) {
    const enterKind: OfficeEventKind = current.kind === 'office' ? 'office_enter' : 'site_enter';
    const at = await writePlaceEvent({
      userId,
      email,
      name,
      sessionId,
      ip: opts.ip,
      point,
      kind: enterKind,
      place: current,
      distanceM: matched.distanceM
    });
    await col.updateOne({ userId }, { $set: { lastEventAt: at, lastEventKind: enterKind } });
    lastKind = enterKind;
  } else if (lastKind) {
    await col.updateOne({ userId }, { $set: { lastEventAt: new Date(), lastEventKind: lastKind } });
  }

  return { tracked: true, inside: current?.kind === 'office' ? true : current ? false : false, event: lastKind, place: placeOut };
}
