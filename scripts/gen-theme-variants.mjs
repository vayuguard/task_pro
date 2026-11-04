import fs from 'node:fs';

const variants = [
  ['dev-terminal', { l: { s: '#eef2f6', r: '#fff', k: '#0b1220', a: '#0891b2', sb: '#030508' }, d: { s: '#05080d', r: '#0a1018', k: '#e2e8f0', a: '#22d3ee', sb: '#030508' }, extra: '--radius:0.4rem;--font-ui:"JetBrains Mono",monospace;' }],
  ['dev-vscode', { l: { s: '#f3f3f3', r: '#fff', k: '#1e1e1e', a: '#0078d4', sb: '#181818' }, d: { s: '#1e1e1e', r: '#252526', k: '#cccccc', a: '#0078d4', sb: '#181818' }, extra: '--radius:0.35rem;' }],
  ['dev-github', { l: { s: '#f6f8fa', r: '#fff', k: '#1f2328', a: '#1a7f37', sb: '#1c2128' }, d: { s: '#22272e', r: '#2d333b', k: '#adbac7', a: '#3fb950', sb: '#1c2128' }, extra: '' }],
  ['dev-matrix', { l: { s: '#eef8f0', r: '#fff', k: '#052e16', a: '#16a34a', sb: '#010403' }, d: { s: '#020805', r: '#06140c', k: '#b6ffce', a: '#00ff66', sb: '#010403' }, extra: '--radius:0.25rem;--font-ui:"JetBrains Mono",monospace;' }],
  ['dev-dracula', { l: { s: '#f5f3ff', r: '#fff', k: '#282a36', a: '#7c3aed', sb: '#21222c' }, d: { s: '#282a36', r: '#2f3241', k: '#f8f8f2', a: '#bd93f9', sb: '#21222c' }, extra: '' }],
  ['design-figma', { l: { s: '#ffffff', r: '#fff', k: '#1a1a1a', a: '#7c3aed', sb: '#1e1e2e' }, d: { s: '#1a1625', r: '#221c30', k: '#f5f3ff', a: '#a78bfa', sb: '#12101a' }, extra: '--radius:1.1rem;--density-gap:1.75rem;' }],
  ['design-pastel', { l: { s: '#faf6f3', r: '#fff', k: '#1c1418', a: '#e11d48', sb: '#2a1f24' }, d: { s: '#120e11', r: '#1c1519', k: '#f5ebe8', a: '#fb7185', sb: '#0c090b' }, extra: '--radius:1.15rem;' }],
  ['design-noir', { l: { s: '#f8f5f6', r: '#fff', k: '#1c1418', a: '#be123c', sb: '#0c0a0e' }, d: { s: '#121016', r: '#1a1520', k: '#f5ebe8', a: '#fb7185', sb: '#0c0a0e' }, extra: '--radius:1rem;' }],
  ['design-gallery', { l: { s: '#fafafa', r: '#fff', k: '#171717', a: '#171717', sb: '#0a0a0a' }, d: { s: '#0a0a0a', r: '#141414', k: '#fafafa', a: '#fafafa', sb: '#000' }, extra: '--radius:0.5rem;' }],
  ['design-neon', { l: { s: '#fdf4ff', r: '#fff', k: '#4a044e', a: '#c026d3', sb: '#08060a' }, d: { s: '#0f0a12', r: '#1a1020', k: '#fce7f3', a: '#f0abfc', sb: '#08060a' }, extra: '--radius:1.2rem;' }],
  ['sales-pipeline', { l: { s: '#fffaf5', r: '#fff', k: '#1a1410', a: '#ea580c', sb: '#1a120c' }, d: { s: '#120e0a', r: '#1a1510', k: '#f5efe6', a: '#fb923c', sb: '#0a0806' }, extra: '--radius:0.75rem;' }],
  ['sales-crm', { l: { s: '#f5f9fc', r: '#fff', k: '#0f172a', a: '#0284c7', sb: '#0c1929' }, d: { s: '#0b1220', r: '#122033', k: '#e2e8f0', a: '#38bdf8', sb: '#071018' }, extra: '' }],
  ['sales-closer', { l: { s: '#fff7f7', r: '#fff', k: '#1c1917', a: '#dc2626', sb: '#1a0a0a' }, d: { s: '#140808', r: '#1f0e0e', k: '#fee2e2', a: '#f87171', sb: '#0c0404' }, extra: '' }],
  ['sales-quota', { l: { s: '#f4faf6', r: '#fff', k: '#14532d', a: '#16a34a', sb: '#0a1610' }, d: { s: '#07140c', r: '#0d1f14', k: '#dcfce7', a: '#4ade80', sb: '#04100a' }, extra: '' }],
  ['sales-hustle', { l: { s: '#fffbeb', r: '#fff', k: '#1c1917', a: '#d97706', sb: '#0a0806' }, d: { s: '#120e0a', r: '#1a140e', k: '#fef3c7', a: '#fbbf24', sb: '#0a0806' }, extra: '' }],
  ['admin-ops', { l: { s: '#f4f7fb', r: '#fff', k: '#0f172a', a: '#0d9488', sb: '#0c1524' }, d: { s: '#080d17', r: '#101827', k: '#e9eef7', a: '#2dd4bf', sb: '#070c15' }, extra: '--radius:0.85rem;' }],
  ['admin-slate', { l: { s: '#f8fafc', r: '#fff', k: '#0f172a', a: '#475569', sb: '#0f172a' }, d: { s: '#0f172a', r: '#1e293b', k: '#e2e8f0', a: '#94a3b8', sb: '#020617' }, extra: '' }],
  ['admin-roster', { l: { s: '#f5f7ff', r: '#fff', k: '#1e293b', a: '#2563eb', sb: '#0b1224' }, d: { s: '#0b1224', r: '#152038', k: '#e2e8f0', a: '#60a5fa', sb: '#070d18' }, extra: '' }],
  ['admin-support', { l: { s: '#f3faf6', r: '#fff', k: '#064e3b', a: '#059669', sb: '#0b1612' }, d: { s: '#07140f', r: '#0e1f18', k: '#d1fae5', a: '#34d399', sb: '#040c09' }, extra: '' }],
  ['admin-control', { l: { s: '#eef4fa', r: '#fff', k: '#0a1018', a: '#0284c7', sb: '#060a10' }, d: { s: '#0a1018', r: '#121a28', k: '#e2e8f0', a: '#38bdf8', sb: '#060a10' }, extra: '--radius:0.5rem;' }],
  ['exec-boardroom', { l: { s: '#f4f5f8', r: '#fff', k: '#0a0e18', a: '#a8843a', sb: '#060810' }, d: { s: '#07090f', r: '#0e121c', k: '#f0ece2', a: '#d4af37', sb: '#04060a' }, extra: '--radius:0.5rem;' }],
  ['exec-platinum', { l: { s: '#f8f9fb', r: '#fff', k: '#0f172a', a: '#64748b', sb: '#111827' }, d: { s: '#111827', r: '#1f2937', k: '#f1f5f9', a: '#94a3b8', sb: '#030712' }, extra: '' }],
  ['exec-midnight', { l: { s: '#eef2f8', r: '#fff', k: '#0b1220', a: '#3b82f6', sb: '#05070c' }, d: { s: '#090b10', r: '#11151f', k: '#e8eef8', a: '#93c5fd', sb: '#05070c' }, extra: '' }],
  ['exec-investor', { l: { s: '#fafafa', r: '#fff', k: '#0a0a0a', a: '#171717', sb: '#000' }, d: { s: '#050505', r: '#111', k: '#f1f5f9', a: '#f8fafc', sb: '#000' }, extra: '--radius:0.35rem;' }],
  ['exec-summit', { l: { s: '#faf6f2', r: '#fff', k: '#1c0a10', a: '#a16207', sb: '#0a0508' }, d: { s: '#140a0e', r: '#1c1014', k: '#f5ebe0', a: '#c4a35a', sb: '#0a0508' }, extra: '' }],
  ['acct-ledger', { l: { s: '#f7f8f5', r: '#fff', k: '#111827', a: '#047857', sb: '#111827' }, d: { s: '#0b100e', r: '#121a16', k: '#e7efe8', a: '#34d399', sb: '#070b09' }, extra: '--radius:0.3rem;--font-ui:"JetBrains Mono",monospace;--panel-border-width:1.5px;' }],
  ['acct-balance', { l: { s: '#f6f7f8', r: '#fff', k: '#111827', a: '#0f766e', sb: '#1f2937' }, d: { s: '#0c1214', r: '#141c1e', k: '#e5eef0', a: '#2dd4bf', sb: '#0a1012' }, extra: '--radius:0.35rem;' }],
  ['acct-audit', { l: { s: '#f4f6f9', r: '#fff', k: '#0f172a', a: '#1e3a5f', sb: '#0b1220' }, d: { s: '#0a1018', r: '#121a28', k: '#e2e8f0', a: '#60a5fa', sb: '#060a12' }, extra: '--radius:0.3rem;' }],
  ['acct-sheet', { l: { s: '#f3faf4', r: '#fff', k: '#14532d', a: '#15803d', sb: '#14532d' }, d: { s: '#07140c', r: '#0d1f14', k: '#dcfce7', a: '#4ade80', sb: '#04100a' }, extra: '--radius:0.25rem;' }],
  ['acct-fiscal', { l: { s: '#f0faf5', r: '#fff', k: '#064e3b', a: '#059669', sb: '#070b09' }, d: { s: '#0b100e', r: '#121a16', k: '#e7efe8', a: '#34d399', sb: '#070b09' }, extra: '--radius:0.35rem;--font-ui:"JetBrains Mono",monospace;' }],
  ['asm-shopfloor', { l: { s: '#f4f4f0', r: '#fff', k: '#1c1917', a: '#ca8a04', sb: '#1c1917' }, d: { s: '#121110', r: '#1c1917', k: '#fafaf9', a: '#facc15', sb: '#0c0a09' }, extra: '--radius:1rem;--panel-border-width:2px;--btn-radius:0.9rem;' }],
  ['asm-safety', { l: { s: '#fff7ed', r: '#fff', k: '#1c1917', a: '#ea580c', sb: '#1c1917' }, d: { s: '#1a0f08', r: '#26170e', k: '#ffedd5', a: '#fb923c', sb: '#0c0805' }, extra: '--radius:1rem;--panel-border-width:2px;' }],
  ['asm-steel', { l: { s: '#f4f4f5', r: '#fff', k: '#18181b', a: '#52525b', sb: '#18181b' }, d: { s: '#18181b', r: '#27272a', k: '#f4f4f5', a: '#a1a1aa', sb: '#09090b' }, extra: '--radius:0.75rem;' }],
  ['asm-hivis', { l: { s: '#f7fee7', r: '#fff', k: '#1a2e05', a: '#65a30d', sb: '#1a2e05' }, d: { s: '#0f1608', r: '#1a2410', k: '#ecfccb', a: '#a3e635', sb: '#0a1005' }, extra: '--radius:1rem;--panel-border-width:2px;' }],
  ['asm-line', { l: { s: '#fafaf9', r: '#fff', k: '#1c1917', a: '#ca8a04', sb: '#0c0a09' }, d: { s: '#121110', r: '#1c1917', k: '#fafaf9', a: '#facc15', sb: '#0c0a09' }, extra: '--radius:1rem;--panel-border-width:2px;' }]
];

function block(id, mode, t, extra) {
  const sel = mode === 'l' ? `html[data-ui-theme='${id}']` : `html[data-ui-theme='${id}'].dark`;
  return `${sel}{--surface:${t.s};--surface-raised:${t.r};--surface-sunken:${t.s};--ink:${t.k};--ink-muted:color-mix(in srgb,${t.k} 65%,transparent);--ink-faint:color-mix(in srgb,${t.k} 40%,transparent);--border:color-mix(in srgb,${t.k} 12%,transparent);--border-strong:color-mix(in srgb,${t.k} 22%,transparent);--accent:${t.a};--accent-hover:color-mix(in srgb,${t.a} 85%,black);--accent-soft:color-mix(in srgb,${t.a} 18%,white);--mesh-a:color-mix(in srgb,${t.a} 14%,transparent);--mesh-b:color-mix(in srgb,${t.a} 8%,transparent);--sidebar-bg:${t.sb};--sidebar-fg:#f8fafc;--sidebar-muted:#94a3b8;--sidebar-hover:color-mix(in srgb,${t.sb} 85%,white);--sidebar-border:color-mix(in srgb,${t.sb} 80%,white);--sidebar-active-bg:${t.a};--sidebar-active-fg:#fff;${extra || ''}}`;
}

let out = '/* Auto-generated work-profile theme variants — do not edit by hand */\n';
for (const [id, cfg] of variants) {
  out += block(id, 'l', cfg.l, cfg.extra) + '\n';
  out += block(id, 'd', cfg.d, cfg.extra) + '\n';
}

out += `
html[data-ui-theme^='dev-'] body{background-image:linear-gradient(color-mix(in srgb,var(--accent) 6%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--accent) 6%,transparent) 1px,transparent 1px),radial-gradient(ellipse 60% 40% at 10% -10%,var(--mesh-a),transparent);background-size:24px 24px,24px 24px,auto}
html[data-ui-theme^='acct-'] .panel{border-radius:var(--radius);box-shadow:none;border-width:1.5px}
html[data-ui-theme^='acct-'] .tabular-nums{font-family:"JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
html[data-ui-theme^='asm-'] .btn,html[data-ui-theme^='asm-'] .btn-primary,html[data-ui-theme^='asm-'] .btn-secondary{min-height:2.75rem;font-weight:800;letter-spacing:.02em;text-transform:uppercase;font-size:.8rem;border-radius:var(--btn-radius)}
html[data-ui-theme^='design-'] .panel{border:none;box-shadow:0 1px 2px rgba(0,0,0,.04),0 16px 40px rgba(0,0,0,.07)}
html[data-ui-theme^='sales-'] .panel{border-top:3px solid var(--accent)}
html[data-ui-theme^='exec-'] .panel{box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 18%,transparent)}
html[data-ui-theme] .panel{border-radius:var(--radius);transition:transform var(--motion-fast,140ms) ease,box-shadow var(--motion-med,280ms) ease}
html[data-ui-theme] .btn:active,html[data-ui-theme] .btn-primary:active{transform:scale(.97)}
html[data-ui-theme] body{font-family:var(--font-ui,var(--font-sans)),system-ui,sans-serif}
`;

fs.writeFileSync(new URL('../src/theme/variants.css', import.meta.url), out);
console.log('wrote', variants.length, 'variants');
