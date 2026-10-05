import type { Task, User } from '../src/types.ts';
import { getCertifiedWorkingHours } from './taskService.ts';
import { isTaskAssignedToUser } from '../src/utils/tasks.ts';

export const SCORE_FORMULA_VERSION = 'industrial-v3';

export type ScoreBand = 'elite' | 'strong' | 'solid' | 'developing' | 'at_risk' | 'unscored';

export interface ScoreComponent {
  id: string;
  label: string;
  weight: number;
  score: number | null;
  detail: string;
}

export interface PerformanceInsight {
  id: string;
  tone: 'positive' | 'neutral' | 'watch';
  title: string;
  detail: string;
}

export interface PerformanceScore {
  formulaVersion: string;
  periodStart: string;
  periodEnd: string;
  userId: string;
  userName: string;
  overall: number | null;
  previousOverall: number | null;
  delta: number | null;
  band: ScoreBand;
  percentile: number | null;
  confidence: 'low' | 'medium' | 'high';
  eligibleTasks: number;
  activeWip: number;
  throughput: number;
  components: ScoreComponent[];
  insights: PerformanceInsight[];
  disclaimer: string;
}

function clip(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function parseDue(due: string): Date | null {
  const d = new Date(due);
  return Number.isNaN(d.getTime()) ? null : d;
}

function inPeriod(iso: string | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  return d >= start && d <= end;
}

function mean(nums: number[]): number {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function stdev(nums: number[]): number {
  if (nums.length < 2) return 0;
  const m = mean(nums);
  const v = mean(nums.map((n) => (n - m) ** 2));
  return Math.sqrt(v);
}

function bandOf(overall: number | null): ScoreBand {
  if (overall == null) return 'unscored';
  if (overall >= 90) return 'elite';
  if (overall >= 80) return 'strong';
  if (overall >= 65) return 'solid';
  if (overall >= 50) return 'developing';
  return 'at_risk';
}

function periodLengthDays(start: Date, end: Date) {
  return Math.max(1, (end.getTime() - start.getTime()) / 86_400_000);
}

function eligibleDone(tasks: Task[], user: User, start: Date, end: Date) {
  return tasks.filter(
    (t) =>
      isTaskAssignedToUser(t, user) &&
      t.status === 'Done' &&
      t.timingTrust === 'certified' &&
      inPeriod(t.completedAt, start, end)
  );
}

function buildInsights(args: {
  overall: number | null;
  components: ScoreComponent[];
  eligible: number;
  activeWip: number;
  delta: number | null;
  onTimeRate: number;
  reworkRate: number;
}): PerformanceInsight[] {
  const out: PerformanceInsight[] = [];
  const byId = Object.fromEntries(args.components.map((c) => [c.id, c]));

  if (args.eligible === 0) {
    out.push({
      id: 'no-data',
      tone: 'neutral',
      title: 'Waiting on certified completions',
      detail: 'Finish In Progress work with the timer so this period can be scored.'
    });
    return out;
  }

  if (args.delta != null && args.delta >= 5) {
    out.push({
      id: 'trend-up',
      tone: 'positive',
      title: 'Improving vs prior period',
      detail: `Overall is up ${args.delta} points versus the previous window.`
    });
  } else if (args.delta != null && args.delta <= -5) {
    out.push({
      id: 'trend-down',
      tone: 'watch',
      title: 'Softening vs prior period',
      detail: `Overall is down ${Math.abs(args.delta)} points — check overdue and rework.`
    });
  }

  if (args.onTimeRate >= 0.9) {
    out.push({
      id: 'delivery-strong',
      tone: 'positive',
      title: 'Reliable delivery',
      detail: `${Math.round(args.onTimeRate * 100)}% of certified completions landed on time.`
    });
  } else if (args.onTimeRate < 0.7) {
    out.push({
      id: 'delivery-watch',
      tone: 'watch',
      title: 'Due-date pressure',
      detail: 'On-time rate is under 70%. Pull due dates forward or shrink WIP.'
    });
  }

  if (args.reworkRate > 0.2) {
    out.push({
      id: 'rework',
      tone: 'watch',
      title: 'Rework is eating capacity',
      detail: `${Math.round(args.reworkRate * 100)}% of completions needed another pass after review.`
    });
  }

  const predict = byId.predictability?.score;
  if (predict != null && predict < 55) {
    out.push({
      id: 'estimates',
      tone: 'watch',
      title: 'Estimate drift',
      detail: 'Actual certified hours are missing estimates. Re-estimate before starting.'
    });
  }

  if (args.activeWip >= 4) {
    out.push({
      id: 'wip',
      tone: 'watch',
      title: 'High work-in-progress',
      detail: `${args.activeWip} active tasks — finish one before picking up another.`
    });
  } else if (args.activeWip === 1) {
    out.push({
      id: 'focus',
      tone: 'positive',
      title: 'Focused execution',
      detail: 'Single active task — good industrial flow discipline.'
    });
  }

  const focus = byId.focus?.score;
  if (focus != null && focus >= 85) {
    out.push({
      id: 'timer-discipline',
      tone: 'positive',
      title: 'Strong timer hygiene',
      detail: 'Work sessions stay active with little pause waste.'
    });
  }

  if (args.overall != null && args.overall >= 85) {
    out.push({
      id: 'top-band',
      tone: 'positive',
      title: 'Operating in the top band',
      detail: 'Keep estimates honest and protect focus blocks.'
    });
  }

  return out.slice(0, 5);
}

export function computePerformanceScore(
  tasks: Task[],
  user: User,
  periodStart: Date,
  periodEnd: Date,
  opts?: { previousOverall?: number | null; percentile?: number | null }
): PerformanceScore {
  const userKey = (user.email || user.name).toLowerCase();
  const mine = eligibleDone(tasks, user, periodStart, periodEnd);
  const eligible = mine.length;
  const days = periodLengthDays(periodStart, periodEnd);

  const activeWip = tasks.filter(
    (t) =>
      isTaskAssignedToUser(t, user) &&
      (t.status === 'In Progress' || t.status === 'Review') &&
      t.timingTrust !== 'legacy'
  ).length;

  let confidence: PerformanceScore['confidence'] = 'low';
  if (eligible >= 10) confidence = 'high';
  else if (eligible >= 4) confidence = 'medium';

  const empty = (extra?: Partial<PerformanceScore>): PerformanceScore => ({
    formulaVersion: SCORE_FORMULA_VERSION,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    userId: userKey,
    userName: user.name,
    overall: null,
    previousOverall: opts?.previousOverall ?? null,
    delta: null,
    band: 'unscored',
    percentile: opts?.percentile ?? null,
    confidence: 'low',
    eligibleTasks: 0,
    activeWip,
    throughput: 0,
    components: [],
    insights: buildInsights({
      overall: null,
      components: [],
      eligible: 0,
      activeWip,
      delta: null,
      onTimeRate: 0,
      reworkRate: 0
    }),
    disclaimer: 'Industrial analytics only — coaching signal, not payroll.',
    ...extra
  });

  if (eligible === 0) return empty();

  // 1) Delivery 25% — on-time completion
  const onTime = mine.filter((t) => {
    const due = parseDue(t.dueDate);
    const done = t.completedAt ? new Date(t.completedAt) : null;
    if (!due || !done) return true;
    return done <= due;
  });
  const onTimeRate = onTime.length / eligible;
  const deliveryScore = clip(onTimeRate * 100, 0, 100);

  // 2) Quality 20% — first-pass acceptance
  const reworked = mine.filter((t) => {
    if (t.reviewOutcome === 'changes_requested') return true;
    if (t.reviewOutcome === 'accepted') return false;
    const hist = t.statusHistory || [];
    let sawReview = false;
    for (const s of hist) {
      if (s.status === 'Review') sawReview = true;
      if (sawReview && s.status === 'In Progress') return true;
    }
    return false;
  });
  const reworkRate = reworked.length / eligible;
  const qualityScore = clip((1 - reworkRate) * 100, 0, 100);

  // 3) Predictability 15% — estimate accuracy
  const predictScores: number[] = [];
  for (const t of mine) {
    const est = t.timeEstimated || 0;
    if (est <= 0) continue;
    const spent = getCertifiedWorkingHours(t);
    const varianceFrac = Math.abs(spent - est) / est;
    const excess = Math.max(0, varianceFrac - 0.08);
    predictScores.push(clip(100 - excess * 180, 0, 100));
  }
  const predictScore = predictScores.length ? mean(predictScores) : 55;

  // 4) Throughput 15% — completions per week vs healthy band (2–8)
  const perWeek = (eligible / days) * 7;
  let throughputScore = 70;
  if (perWeek >= 2 && perWeek <= 8) throughputScore = 95;
  else if (perWeek > 8 && perWeek <= 12) throughputScore = 85;
  else if (perWeek >= 1) throughputScore = 65;
  else throughputScore = 40;
  throughputScore = clip(throughputScore, 0, 100);

  // 5) Cycle time 10% — faster certified cycle is better (normalized)
  const cycleDays: number[] = [];
  for (const t of mine) {
    const hist = t.statusHistory || [];
    const startSeg = hist.find((s) => s.status === 'In Progress');
    const doneAt = t.completedAt ? new Date(t.completedAt) : null;
    const startedAt = startSeg?.startedAt
      ? new Date(startSeg.startedAt)
      : t.createdDate
        ? new Date(t.createdDate)
        : null;
    if (!startedAt || !doneAt || Number.isNaN(startedAt.getTime()) || Number.isNaN(doneAt.getTime())) continue;
    const d = (doneAt.getTime() - startedAt.getTime()) / 86_400_000;
    if (d >= 0 && d < 90) cycleDays.push(d);
  }
  const avgCycle = cycleDays.length ? mean(cycleDays) : 5;
  // 0–2 days excellent, 7+ days weak
  const cycleScore = clip(100 - Math.max(0, avgCycle - 1.5) * 12, 0, 100);

  // 6) Focus / WIP discipline 10%
  const pausedRatio =
    mine.filter((t) => t.timerPaused).length / Math.max(1, mine.length);
  const wipPenalty = clip(activeWip - 2, 0, 6) * 8;
  const focusScore = clip(100 - pausedRatio * 40 - wipPenalty, 0, 100);

  // 7) Consistency 5% — stable on-time pattern
  const onTimeFlags = mine.map((t) => {
    const due = parseDue(t.dueDate);
    const done = t.completedAt ? new Date(t.completedAt) : null;
    if (!due || !done) return 1;
    return done <= due ? 1 : 0;
  });
  const consistencyScore = clip(100 - stdev(onTimeFlags) * 120, 0, 100);

  const components: ScoreComponent[] = [
    {
      id: 'delivery',
      label: 'Delivery reliability',
      weight: 25,
      score: Math.round(deliveryScore),
      detail: `${onTime.length}/${eligible} on time`
    },
    {
      id: 'quality',
      label: 'First-pass quality',
      weight: 20,
      score: Math.round(qualityScore),
      detail: `${eligible - reworked.length}/${eligible} first-pass`
    },
    {
      id: 'predictability',
      label: 'Estimate accuracy',
      weight: 15,
      score: Math.round(predictScore),
      detail: `${predictScores.length} estimated tasks`
    },
    {
      id: 'throughput',
      label: 'Throughput',
      weight: 15,
      score: Math.round(throughputScore),
      detail: `${perWeek.toFixed(1)} completions / week`
    },
    {
      id: 'cycle',
      label: 'Cycle time',
      weight: 10,
      score: Math.round(cycleScore),
      detail: cycleDays.length ? `${avgCycle.toFixed(1)} day avg` : 'Limited cycle data'
    },
    {
      id: 'focus',
      label: 'Focus discipline',
      weight: 10,
      score: Math.round(focusScore),
      detail: `${activeWip} active WIP`
    },
    {
      id: 'consistency',
      label: 'Consistency',
      weight: 5,
      score: Math.round(consistencyScore),
      detail: 'Stability of on-time outcomes'
    }
  ];

  const overall = Math.round(
    (deliveryScore * 25 +
      qualityScore * 20 +
      predictScore * 15 +
      throughputScore * 15 +
      cycleScore * 10 +
      focusScore * 10 +
      consistencyScore * 5) /
      100
  );

  const previousOverall = opts?.previousOverall ?? null;
  const delta =
    previousOverall != null && Number.isFinite(previousOverall) ? overall - previousOverall : null;

  return {
    formulaVersion: SCORE_FORMULA_VERSION,
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    userId: userKey,
    userName: user.name,
    overall,
    previousOverall,
    delta,
    band: bandOf(overall),
    percentile: opts?.percentile ?? null,
    confidence,
    eligibleTasks: eligible,
    activeWip,
    throughput: Number(perWeek.toFixed(2)),
    components,
    insights: buildInsights({
      overall,
      components,
      eligible,
      activeWip,
      delta,
      onTimeRate,
      reworkRate
    }),
    disclaimer: 'Industrial analytics only — coaching signal, not payroll. Certified Mon–Sat business hours.'
  };
}

export function computeTeamPerformance(
  tasks: Task[],
  members: User[],
  periodStart: Date,
  periodEnd: Date
): PerformanceScore[] {
  const prevEnd = new Date(periodStart.getTime() - 1);
  const span = periodEnd.getTime() - periodStart.getTime();
  const prevStart = new Date(prevEnd.getTime() - span);

  const raw = members.map((m) => {
    const prev = computePerformanceScore(tasks, m, prevStart, prevEnd);
    return computePerformanceScore(tasks, m, periodStart, periodEnd, {
      previousOverall: prev.overall
    });
  });

  const ranked = [...raw]
    .filter((s) => s.overall != null)
    .sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1));

  return raw.map((s) => {
    if (s.overall == null || ranked.length === 0) return s;
    const rank = ranked.findIndex((r) => r.userId === s.userId);
    if (rank < 0) return s;
    const percentile = Math.round(((ranked.length - rank) / ranked.length) * 100);
    return { ...s, percentile };
  });
}
