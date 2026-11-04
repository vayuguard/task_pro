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
    <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {THEME_PACKS.map((pack) => {
        const selected = value === pack.id;
        return (
          <button
            key={pack.id}
            type="button"
            onClick={() => onChange(pack.id)}
            className={`text-left rounded-xl border p-3 transition-all ${
              selected
                ? 'border-accent ring-2 ring-accent/30 bg-accent-soft/40'
                : 'border-border hover:border-border-strong bg-surface-raised'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <span
                className="h-8 w-8 rounded-lg border border-border shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${pack.swatches.sidebar} 40%, ${pack.swatches.surface} 40%, ${pack.swatches.surface} 70%, ${pack.swatches.accent} 70%)`
                }}
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{pack.label}</p>
                <p className="text-[11px] text-ink-muted truncate">{pack.recommendedFor}</p>
              </div>
            </div>
            {!compact && <p className="text-xs text-ink-muted leading-snug">{pack.description}</p>}
            <div className="flex gap-1.5 mt-2">
              {[pack.swatches.accent, pack.swatches.surface, pack.swatches.sidebar].map((c) => (
                <span
                  key={c}
                  className="h-3 w-3 rounded-full border border-border"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** Mini live preview of surfaces under the selected pack (does not change the live app theme). */
export function ThemeLivePreview({ themeId }: { themeId: UiThemeId }) {
  const pack = THEME_PACKS.find((p) => p.id === themeId) || THEME_PACKS[3];
  return (
    <div
      className="rounded-xl overflow-hidden border border-border text-xs"
      style={{ background: pack.swatches.surface, color: pack.id === 'designer' || pack.id === 'sales' || pack.id === 'admin' ? '#0f172a' : '#e9eef7' }}
    >
      <div
        className="flex"
        style={{ minHeight: 120 }}
      >
        <div
          className="w-16 shrink-0 p-2 space-y-1.5"
          style={{ background: pack.swatches.sidebar, color: '#f1f5f9' }}
        >
          <div className="h-2 w-10 rounded" style={{ background: 'rgba(255,255,255,0.25)' }} />
          <div className="h-2 w-8 rounded" style={{ background: pack.swatches.accent }} />
          <div className="h-2 w-9 rounded" style={{ background: 'rgba(255,255,255,0.15)' }} />
        </div>
        <div className="flex-1 p-3 space-y-2">
          <p className="font-semibold text-[11px]" style={{ opacity: 0.9 }}>
            {pack.label} preview
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-md h-8 border"
                style={{
                  background: pack.id === 'developer' || pack.id === 'executive' ? 'rgba(255,255,255,0.06)' : '#fff',
                  borderColor: 'rgba(0,0,0,0.08)'
                }}
              />
            ))}
          </div>
          <div
            className="h-6 rounded-md flex items-center justify-center font-bold text-[10px]"
            style={{ background: pack.swatches.accent, color: pack.id === 'executive' ? '#0a0e18' : '#fff' }}
          >
            Primary action
          </div>
        </div>
      </div>
    </div>
  );
}
