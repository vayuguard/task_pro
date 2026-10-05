import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../auth/AuthContext';
import { useData } from '../context/DataContext';
import { apiGetPerformance, type PerformanceScoreDto } from '../api/client';
import { PageHeader, Panel } from '../components/ui/Panel';
import { PageLoading } from '../components/ui/Skeleton';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { ProgressRing } from '../components/ui/Progress';

type Period = '7d' | '30d' | '90d';

const BAND_LABEL: Record<NonNullable<PerformanceScoreDto['band']>, string> = {
  elite: 'Elite',
  strong: 'Strong',
  solid: 'Solid',
  developing: 'Developing',
  at_risk: 'At risk',
  unscored: 'Unscored'
};

function exportCsv(scores: PerformanceScoreDto[], period: Period) {
  const rows = [
    [
      'Name',
      'Overall',
      'Band',
      'Delta',
      'Percentile',
      'Confidence',
      'Eligible',
      'Throughput/wk',
      'WIP',
      'Delivery',
      'Quality',
      'Predictability',
      'Throughput',
      'Cycle',
      'Focus',
      'Consistency'
    ]
  ];
  for (const s of scores) {
    const c = Object.fromEntries(s.components.map((x) => [x.id, x.score ?? '']));
    rows.push([
      s.userName,
      String(s.overall ?? ''),
      s.band || '',
      String(s.delta ?? ''),
      String(s.percentile ?? ''),
      s.confidence,
      String(s.eligibleTasks),
      String(s.throughput ?? ''),
      String(s.activeWip ?? ''),
      String(c.delivery ?? ''),
      String(c.quality ?? ''),
      String(c.predictability ?? ''),
      String(c.throughput ?? ''),
      String(c.cycle ?? ''),
      String(c.focus ?? ''),
      String(c.consistency ?? '')
    ]);
  }
  const csv = rows.map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vayudesk-performance-${period}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function meaningOf(score: PerformanceScoreDto): string {
  if (score.overall == null) return 'Not enough certified completed work yet to score this period.';
  if (score.confidence === 'low') return 'Early signal only — keep completing certified tasks for a steadier picture.';
  if (score.band === 'elite') return 'Top-tier industrial execution. Protect focus and keep estimates honest.';
  if (score.band === 'strong') return 'Strong delivery system. Watch rework and WIP so quality stays high.';
  if (score.band === 'solid') return 'Reliable mid-band performance. Tighten due dates and estimate variance.';
  if (score.band === 'developing') return 'Building consistency. Finish WIP before taking new work.';
  return 'At-risk band. Prioritize overdue tasks and first-pass quality.';
}

function toneClass(tone: 'positive' | 'neutral' | 'watch') {
  if (tone === 'positive') return 'border-success/30 bg-success/10';
  if (tone === 'watch') return 'border-warning/30 bg-warning/10';
  return 'border-border bg-surface-sunken/40';
}

export default function PerformancePage() {
  const { session } = useAuth();
  const { teamMembers } = useData();
  const { toast } = useToast();
  const isAdmin = session?.role === 'admin';
  const reducedMotion = useReducedMotion();
  const [period, setPeriod] = useState<Period>('30d');
  const [selectedUser, setSelectedUser] = useState<string>('');
  const [score, setScore] = useState<PerformanceScoreDto | null>(null);
  const [teamScores, setTeamScores] = useState<PerformanceScoreDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const userId = isAdmin && selectedUser ? selectedUser : session?.email;
    apiGetPerformance(period, userId || undefined)
      .then((res) => {
        if ('scores' in res) {
          setTeamScores(res.scores);
          setScore(null);
        } else {
          setScore(res.score);
          setTeamScores([]);
        }
      })
      .catch(() => toast('Could not load performance data', 'error'))
      .finally(() => setLoading(false));
  }, [period, selectedUser, isAdmin, session?.email, toast]);

  const display = score || (teamScores.length === 1 ? teamScores[0] : null);
  const sortedTeam = useMemo(
    () => [...teamScores].sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1)),
    [teamScores]
  );
  const teamAvg = useMemo(() => {
    const vals = sortedTeam.map((s) => s.overall).filter((n): n is number => n != null);
    if (!vals.length) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [sortedTeam]);

  return (
    <div>
      <PageHeader
        title="Performance"
        subtitle="Industrial scorecard · certified business hours · coaching signal only"
        action={
          isAdmin && sortedTeam.length > 0 ? (
            <Button variant="secondary" onClick={() => exportCsv(sortedTeam, period)}>
              Export CSV
            </Button>
          ) : undefined
        }
      />

      <Panel className="mb-6 border-border bg-accent-soft/30">
        <p className="text-sm text-ink">
          Score blends delivery, first-pass quality, estimate accuracy, throughput, cycle time, focus discipline, and
          consistency. Certified Mon–Sat 10:00–18:00 IST only. Sunday/holidays credit zero. Not for salary decisions.
        </p>
      </Panel>

      <div className="flex flex-wrap gap-2 mb-6">
        {(['7d', '30d', '90d'] as Period[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`chip ${period === p ? 'chip-active' : ''}`}
          >
            {p}
          </button>
        ))}
      </div>

      {isAdmin && (
        <div className="flex flex-wrap gap-2 mb-6">
          <button type="button" onClick={() => setSelectedUser('')} className={`chip ${!selectedUser ? 'chip-active' : ''}`}>
            All team
          </button>
          {teamMembers.map((m) => (
            <button
              key={m.email || m.name}
              type="button"
              onClick={() => setSelectedUser((m.email || m.name).toLowerCase())}
              className={`chip ${selectedUser === (m.email || m.name).toLowerCase() ? 'chip-active' : ''}`}
            >
              {m.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <PageLoading />
      ) : isAdmin && !selectedUser && sortedTeam.length > 0 ? (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <Panel className="p-4">
              <p className="text-xs uppercase tracking-wide text-ink-muted">Team average</p>
              <p className="text-3xl font-bold tabular-nums mt-1">{teamAvg ?? '—'}</p>
            </Panel>
            <Panel className="p-4">
              <p className="text-xs uppercase tracking-wide text-ink-muted">Scored people</p>
              <p className="text-3xl font-bold tabular-nums mt-1">
                {sortedTeam.filter((s) => s.overall != null).length}/{sortedTeam.length}
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-xs uppercase tracking-wide text-ink-muted">Top performer</p>
              <p className="text-lg font-semibold mt-1 truncate">{sortedTeam[0]?.userName || '—'}</p>
              <p className="text-sm text-ink-muted tabular-nums">{sortedTeam[0]?.overall ?? '—'}</p>
            </Panel>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedTeam.map((s, idx) => (
              <button
                key={s.userId}
                type="button"
                className="panel p-4 text-left hover:border-accent/40 transition-colors"
                onClick={() => setSelectedUser(s.userId)}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{s.userName}</p>
                  <span className="text-[10px] font-bold uppercase text-ink-muted">#{idx + 1}</span>
                </div>
                <p className="text-3xl font-bold mt-1 tabular-nums">{s.overall ?? '—'}</p>
                <p className="text-xs text-ink-muted mt-1">
                  {BAND_LABEL[s.band || 'unscored']}
                  {s.delta != null ? ` · ${s.delta > 0 ? '+' : ''}${s.delta}` : ''}
                  {s.percentile != null ? ` · P${s.percentile}` : ''}
                </p>
                <p className="text-xs text-ink-muted mt-1">
                  {s.eligibleTasks} tasks · {s.throughput ?? 0}/wk · WIP {s.activeWip ?? 0}
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : display ? (
        <div className="space-y-6">
          <Panel>
            <div className="flex flex-wrap items-center gap-6">
              <ProgressRing value={display.overall ?? 0} size={104} label="Overall" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-4xl font-bold tabular-nums">{display.overall ?? '—'}</p>
                  <span className="chip chip-active text-xs">{BAND_LABEL[display.band || 'unscored']}</span>
                  {display.delta != null && (
                    <span className={`text-sm font-semibold tabular-nums ${display.delta >= 0 ? 'text-success' : 'text-warning'}`}>
                      {display.delta > 0 ? '+' : ''}
                      {display.delta} vs prior
                    </span>
                  )}
                </div>
                <p className="text-sm text-ink-muted mt-1">
                  {display.eligibleTasks} eligible · {display.confidence} confidence
                  {display.percentile != null ? ` · team percentile P${display.percentile}` : ''}
                  {display.throughput != null ? ` · ${display.throughput}/wk` : ''}
                  {display.activeWip != null ? ` · WIP ${display.activeWip}` : ''}
                </p>
                <p className="text-sm text-ink mt-3">{meaningOf(display)}</p>
              </div>
            </div>
          </Panel>

          {(display.insights?.length || 0) > 0 && (
            <div className="grid sm:grid-cols-2 gap-3">
              {display.insights!.map((insight) => (
                <div key={insight.id} className={`rounded-xl border p-4 ${toneClass(insight.tone)}`}>
                  <p className="font-semibold text-sm">{insight.title}</p>
                  <p className="text-xs text-ink-muted mt-1">{insight.detail}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            {display.components.map((c) => (
              <div key={c.id} className="panel p-4">
                <div className="flex justify-between text-sm font-semibold">
                  <span>
                    {c.label} ({c.weight}%)
                  </span>
                  <span className="tabular-nums">{c.score ?? '—'}</span>
                </div>
                <div className="h-1.5 bg-surface-sunken rounded-full mt-2 overflow-hidden">
                  {(() => {
                    const pct = Math.max(0, Math.min(100, c.score ?? 0));
                    return reducedMotion ? (
                      <div className="h-full bg-accent rounded-full" style={{ width: `${pct}%` }} />
                    ) : (
                      <motion.div
                        className="h-full bg-accent rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                      />
                    );
                  })()}
                </div>
                <p className="text-xs text-ink-muted mt-2">{c.detail}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-faint">{display.disclaimer}</p>
        </div>
      ) : (
        <Panel>
          <p className="text-sm text-ink-muted">Insufficient certified completed work in this period.</p>
        </Panel>
      )}
    </div>
  );
}
