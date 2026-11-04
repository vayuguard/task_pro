import fs from 'fs';
const p = 'src/index.css';
let s = fs.readFileSync(p, 'utf8');
const start = s.indexOf('/* ---------- Work-profile UI themes (data-ui-theme) ---------- */');
const end = s.indexOf('@layer base {');
if (start < 0 || end < 0) {
  console.error('markers missing', start, end);
  process.exit(1);
}
const insert = `/* ---------- Work-profile UI themes (data-ui-theme) ---------- */
:root {
  --radius: 0.9rem;
  --radius-sm: 0.55rem;
  --density-gap: 1.5rem;
  --btn-radius: 0.75rem;
  --motion-fast: 140ms;
  --motion-med: 280ms;
  --motion-slow: 520ms;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-spring: cubic-bezier(0.34, 1.4, 0.64, 1);
  --panel-border-width: 1px;
  --panel-shadow: var(--elevation-1);
  --font-ui: var(--font-sans);
  --tracking-tightness: -0.02em;
}

@import './theme/variants.css';

@keyframes theme-rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes theme-glow {
  0%,
  100% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 0%, transparent);
  }
  50% {
    box-shadow: 0 0 24px 0 color-mix(in srgb, var(--accent) 28%, transparent);
  }
}

html[data-ui-theme] .theme-rise {
  animation: theme-rise var(--motion-med) var(--ease-out) both;
}

html[data-ui-theme^='sales-'] .btn-primary,
html[data-ui-theme^='asm-'] .btn-primary {
  animation: theme-glow 3.2s ease-in-out infinite;
}

`;
fs.writeFileSync(p, s.slice(0, start) + insert + s.slice(end));
console.log('patched index.css');
