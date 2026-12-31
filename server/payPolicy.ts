import { getDb } from './db.ts';

export type OvertimeMethod = 'hourly' | 'multiplier_1_5' | 'multiplier_2' | 'fixed';
export type ExtraDayMethod = 'fixed' | 'daily' | 'daily_1_5' | 'daily_2' | 'comp_leave' | 'custom';

export type PayPolicy = {
  overtimeMethod: OvertimeMethod;
  overtimeFixedAmount: number;
  extraDayMethod: ExtraDayMethod;
  extraDayFixedAmount: number;
  extraDayCustomAmount: number;
  standardDayHours: number;
  gpsAccuracyLimitM: number;
};

export const DEFAULT_PAY_POLICY: PayPolicy = {
  overtimeMethod: 'multiplier_1_5',
  overtimeFixedAmount: 0,
  extraDayMethod: 'daily',
  extraDayFixedAmount: 0,
  extraDayCustomAmount: 0,
  standardDayHours: 8,
  gpsAccuracyLimitM: 150
};

const OT_METHODS: OvertimeMethod[] = ['hourly', 'multiplier_1_5', 'multiplier_2', 'fixed'];
const EXTRA_METHODS: ExtraDayMethod[] = ['fixed', 'daily', 'daily_1_5', 'daily_2', 'comp_leave', 'custom'];

export async function getPayPolicy(): Promise<PayPolicy> {
  const doc = await getDb().collection('meta').findOne({ key: 'pay_policy' });
  if (!doc) return { ...DEFAULT_PAY_POLICY };
  return {
    overtimeMethod: OT_METHODS.includes(doc.overtimeMethod) ? doc.overtimeMethod : DEFAULT_PAY_POLICY.overtimeMethod,
    overtimeFixedAmount: Math.max(0, Number(doc.overtimeFixedAmount) || 0),
    extraDayMethod: EXTRA_METHODS.includes(doc.extraDayMethod) ? doc.extraDayMethod : DEFAULT_PAY_POLICY.extraDayMethod,
    extraDayFixedAmount: Math.max(0, Number(doc.extraDayFixedAmount) || 0),
    extraDayCustomAmount: Math.max(0, Number(doc.extraDayCustomAmount) || 0),
    standardDayHours: Math.min(16, Math.max(1, Number(doc.standardDayHours) || 8)),
    gpsAccuracyLimitM: Math.min(500, Math.max(20, Number(doc.gpsAccuracyLimitM) || 150))
  };
}

export async function savePayPolicy(input: Partial<PayPolicy>): Promise<PayPolicy> {
  const current = await getPayPolicy();
  const next: PayPolicy = {
    overtimeMethod: OT_METHODS.includes(input.overtimeMethod as OvertimeMethod)
      ? (input.overtimeMethod as OvertimeMethod)
      : current.overtimeMethod,
    overtimeFixedAmount: Math.max(0, Number(input.overtimeFixedAmount ?? current.overtimeFixedAmount) || 0),
    extraDayMethod: EXTRA_METHODS.includes(input.extraDayMethod as ExtraDayMethod)
      ? (input.extraDayMethod as ExtraDayMethod)
      : current.extraDayMethod,
    extraDayFixedAmount: Math.max(0, Number(input.extraDayFixedAmount ?? current.extraDayFixedAmount) || 0),
    extraDayCustomAmount: Math.max(0, Number(input.extraDayCustomAmount ?? current.extraDayCustomAmount) || 0),
    standardDayHours: Math.min(16, Math.max(1, Number(input.standardDayHours ?? current.standardDayHours) || 8)),
    gpsAccuracyLimitM: Math.min(500, Math.max(20, Number(input.gpsAccuracyLimitM ?? current.gpsAccuracyLimitM) || 150))
  };
  await getDb().collection('meta').updateOne(
    { key: 'pay_policy' },
    { $set: { key: 'pay_policy', ...next, updatedAt: new Date() } },
    { upsert: true }
  );
  return next;
}

export function hourlyRate(monthlySalary: number, workingDays: number, standardDayHours: number): number {
  if (workingDays <= 0 || standardDayHours <= 0) return 0;
  return monthlySalary / (workingDays * standardDayHours);
}

export function overtimeAmount(hours: number, monthlySalary: number, workingDays: number, policy: PayPolicy): number {
  if (hours <= 0) return 0;
  if (policy.overtimeMethod === 'fixed') return round2(policy.overtimeFixedAmount);
  const base = hourlyRate(monthlySalary, workingDays, policy.standardDayHours);
  const mult = policy.overtimeMethod === 'multiplier_2' ? 2 : policy.overtimeMethod === 'hourly' ? 1 : 1.5;
  return round2(hours * base * mult);
}

export function extraDayAmount(monthlySalary: number, workingDays: number, policy: PayPolicy): number {
  const daily = workingDays > 0 ? monthlySalary / workingDays : 0;
  if (policy.extraDayMethod === 'comp_leave') return 0;
  if (policy.extraDayMethod === 'fixed') return round2(policy.extraDayFixedAmount);
  if (policy.extraDayMethod === 'custom') return round2(policy.extraDayCustomAmount);
  if (policy.extraDayMethod === 'daily_1_5') return round2(daily * 1.5);
  if (policy.extraDayMethod === 'daily_2') return round2(daily * 2);
  return round2(daily);
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
