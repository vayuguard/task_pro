import { THEME_PACKS, type UiThemeId } from '../../theme/packs';

export function ThemePicker({
  value,
  onChange,
  compact = false
}: {
  value: UiThemeId;
  onChange: (id: UiThemeId) => void;
  compact?: boolean;
}) {
  return (
    <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
      {THEME_PACKS.map((pack) => {
        const selected = value === pack.id;
        return (
          <button
            key={pack.id}
            type="button"
            onClick={() => onChange(pack.id)}
            className={`group text-left rounded-2xl border p-3.5 transition-all duration-200 ${
              selected
                ? 'border-accent ring-2 ring-accent/35 bg-accent-soft/50 scale-[1.01]'
                : 'border-border hover:border-border-strong hover:-translate-y-0.5 bg-surface-raised'
            }`}
          >
            <div
              className="h-14 rounded-xl mb-3 overflow-hidden relative border border-border"
              style={{ background: pack.swatches.surface }}
            >
              <div
                className="absolute inset-y-0 left-0 w-5"
                style={{ background: pack.swatches.sidebar }}
              />
              <div className="absolute top-2 left-7 right-2 flex gap-1">
                <span className="h-2 flex-1 rounded" style={{ background: pack.swatches.accent, opacity: 0.9 }} />
                <span className="h-2 w-8 rounded" style={{ background: pack.swatches.ink, opacity: 0.15 }} />
              </div>
              <div className="absolute bottom-2 left-7 right-2 grid grid-cols-3 gap-1">
                {[0.35, 0.55, 0.25].map((o, i) => (
                  <span
                    key={i}
                    className="h-5 rounded-md"
                    style={{ background: pack.swatches.ink, opacity: o * 0.2 }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{pack.label}</p>
                <p className="text-[11px] text-ink-muted truncate">{pack.recommendedFor}</p>
              </div>
              {selected && (
                <span className="text-[10px] font-bold uppercase tracking-wide text-accent shrink-0">Active</span>
              )}
            </div>
            {!compact && (
              <p className="text-xs text-ink-muted leading-snug mt-2">{pack.description}</p>
            )}
            <div className="flex items-center gap-2 mt-2.5">
              <span className="text-[10px] uppercase tracking-wide text-ink-faint">{pack.density}</span>
              <span className="text-ink-faint">·</span>
              <span className="text-[10px] uppercase tracking-wide text-ink-faint">{pack.motion}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function ThemeLivePreview({ themeId }: { themeId: UiThemeId }) {
  const pack = THEME_PACKS.find((p) => p.id === themeId) || THEME_PACKS.find((p) => p.id === 'admin')!;
  const lightInk = ['designer', 'sales', 'admin', 'accountant', 'assembly'].includes(pack.id);
  return (
    <div
      className="rounded-2xl overflow-hidden border border-border shadow-lifted theme-rise"
      style={{ background: pack.swatches.surface, color: lightInk ? pack.swatches.ink : '#e9eef7' }}
    >
      <div className="flex min-h-[140px]">
        <div className="w-[4.25rem] shrink-0 p-2.5 space-y-2" style={{ background: pack.swatches.sidebar, color: '#f8fafc' }}>
          <div className="h-2.5 w-10 rounded-full" style={{ background: 'rgba(255,255,255,0.28)' }} />
          <div className="h-2.5 w-9 rounded-full" style={{ background: pack.swatches.accent }} />
          <div className="h-2.5 w-8 rounded-full" style={{ background: 'rgba(255,255,255,0.16)' }} />
          <div className="h-2.5 w-10 rounded-full" style={{ background: 'rgba(255,255,255,0.12)' }} />
        </div>
        <div className="flex-1 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-xs tracking-tight">{pack.label} workspace</p>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-full"
              style={{ background: pack.swatches.accent, color: pack.id === 'executive' || pack.id === 'assembly' ? '#111' : '#fff' }}
            >
              Live
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-lg h-11 border flex flex-col justify-end p-1.5"
                style={{
                  background: lightInk ? '#fff' : 'rgba(255,255,255,0.05)',
                  borderColor: 'rgba(0,0,0,0.08)',
                  animationDelay: `${i * 60}ms`
                }}
              >
                <span className="h-1.5 w-6 rounded" style={{ background: pack.swatches.accent, opacity: 0.8 }} />
              </div>
            ))}
          </div>
          <div
            className="h-8 rounded-lg flex items-center justify-center font-bold text-[11px] tracking-wide"
            style={{
              background: pack.swatches.accent,
              color: pack.id === 'executive' || pack.id === 'assembly' ? '#111' : '#fff'
            }}
          >
            Primary action
          </div>
        </div>
      </div>
    </div>
  );
}
