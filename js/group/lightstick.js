// =========================================================
// lightstick.js – kreslenie lightsticku fandomu (SVG)
// Efekty (bliká / dúha / pulzuje) sú CSS animácie podľa triedy,
// takže lightstick sa dá rovnako použiť v Dance Practice aj v publiku
// na Comeback Show.
// =========================================================

export const LIGHTSTICK_SHAPES = [
  { id: 'heart', label: 'Srdce', emoji: '💗' },
  { id: 'star', label: 'Hviezda', emoji: '⭐' },
  { id: 'ball', label: 'Guľa', emoji: '🔮' },
  { id: 'mic', label: 'Mikrofón', emoji: '🎤' },
];

export const LIGHTSTICK_EFFECTS = [
  { id: 'pulse', label: 'Pulzuje', emoji: '💓' },
  { id: 'blink', label: 'Bliká', emoji: '✨' },
  { id: 'rainbow', label: 'Dúha', emoji: '🌈' },
];

export const LIGHTSTICK_COLORS = [
  '#ff6ec7', '#a66bff', '#3ff3e0', '#ffe066', '#ff9f5a',
  '#6aa8ff', '#ff4d6d', '#7be08a', '#ffffff',
];

export const DEFAULT_LIGHTSTICK = { shape: 'heart', color: '#ff6ec7', effect: 'pulse' };

/** Body päťcípej hviezdy okolo stredu (cx, cy). */
function starPoints(cx, cy, outer, inner) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** Svietiaca hlava lightsticku podľa tvaru. */
function head(shape, color) {
  const soft = 'rgba(255,255,255,0.55)';
  switch (shape) {
    case 'star':
      return `<polygon fill="${color}" stroke="#ffffff" stroke-width="4" stroke-linejoin="round" points="${starPoints(60, 74, 54, 24)}"/>
              <polygon fill="${soft}" points="${starPoints(60, 74, 24, 11)}"/>`;
    case 'ball':
      return `<circle cx="60" cy="72" r="47" fill="${color}" stroke="#ffffff" stroke-width="4"/>
              <ellipse cx="44" cy="54" rx="16" ry="11" fill="${soft}" transform="rotate(-30 44 54)"/>
              <circle cx="60" cy="72" r="18" fill="rgba(255,255,255,0.35)"/>`;
    case 'mic':
      return `<rect x="24" y="22" width="72" height="100" rx="36" fill="${color}" stroke="#ffffff" stroke-width="4"/>
              <g stroke="rgba(255,255,255,0.6)" stroke-width="3">
                <path d="M30 52 H90 M26 72 H94 M30 92 H90"/>
                <path d="M60 24 V120 M40 30 V114 M80 30 V114"/>
              </g>
              <ellipse cx="44" cy="44" rx="10" ry="7" fill="${soft}" transform="rotate(-30 44 44)"/>`;
    case 'heart':
    default:
      return `<path fill="${color}" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"
                d="M60 122 C18 92 6 62 25 42 C40 26 56 32 60 50 C64 32 80 26 95 42 C114 62 102 92 60 122 Z"/>
              <ellipse cx="38" cy="52" rx="11" ry="8" fill="${soft}" transform="rotate(-35 38 52)"/>
              <path fill="rgba(255,255,255,0.3)" d="M60 100 C36 84 30 68 40 58 C48 52 56 56 60 66 C64 56 72 52 80 58 C90 68 84 84 60 100 Z"/>`;
  }
}

/**
 * SVG lightsticku ako text. Obalí ho <span class="lightstick fx-…"> s CSS premennou
 * --ls (farba žiary). Veľkosť sa určuje cez CSS (šírka/výška obalu).
 */
export function lightstickHTML(config, { className = '' } = {}) {
  const c = Object.assign({}, DEFAULT_LIGHTSTICK, config);
  return `<span class="lightstick fx-${c.effect} ${className}" style="--ls: ${c.color}">
    <svg viewBox="0 0 120 260" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="47" y="136" width="26" height="114" rx="13" fill="#2a2140"/>
      <rect x="47" y="156" width="26" height="6" fill="${c.color}" opacity="0.8"/>
      <circle cx="60" cy="184" r="5" fill="${c.color}"/>
      <rect x="40" y="118" width="40" height="24" rx="9" fill="#d9d4e8"/>
      <rect x="40" y="126" width="40" height="4" fill="#b3abc9"/>
      <g class="ls-head">${head(c.shape, c.color)}</g>
    </svg>
  </span>`;
}
