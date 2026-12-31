import { randomBytes } from 'node:crypto';
import { getDb } from './db.ts';

export type WorkSite = {
  id: string;
  label: string;
  lat: number;
  lng: number;
  radiusM: number;
};

function valid(lat: number, lng: number, radiusM: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    Number.isFinite(radiusM) &&
    radiusM >= 30 &&
    radiusM <= 5000
  );
}

export async function listWorkSites(): Promise<WorkSite[]> {
  const docs = await getDb().collection('work_sites').find({}).sort({ label: 1 }).toArray();
  return docs
    .map((d) => ({
      id: String(d.id || ''),
      label: String(d.label || 'Site'),
      lat: Number(d.lat),
      lng: Number(d.lng),
      radiusM: Number(d.radiusM)
    }))
    .filter((s) => s.id && valid(s.lat, s.lng, s.radiusM));
}

export async function createWorkSite(input: {
  label?: string;
  lat: number;
  lng: number;
  radiusM?: number;
}): Promise<WorkSite> {
  const radiusM = typeof input.radiusM === 'number' ? Math.round(input.radiusM) : 200;
  if (!valid(input.lat, input.lng, radiusM)) {
    throw new Error('Site needs valid coordinates and a radius between 30m and 5000m.');
  }
  const site: WorkSite = {
    id: `site-${Date.now()}-${randomBytes(3).toString('hex')}`,
    label: String(input.label || '').trim() || 'Site',
    lat: input.lat,
    lng: input.lng,
    radiusM
  };
  await getDb().collection('work_sites').insertOne({ ...site, createdAt: new Date() });
  return site;
}

export async function deleteWorkSite(id: string): Promise<boolean> {
  const result = await getDb().collection('work_sites').deleteOne({ id });
  return result.deletedCount > 0;
}
