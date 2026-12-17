// =========================================================
// ui.js – drobné spoločné pomôcky pre rozhranie
// =========================================================

/** Bezpečné vloženie textu od používateľa do HTML šablóny. */
export function esc(value) {
  // replace s regulárnym výrazom namiesto replaceAll (staršie prehliadače)
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, (ch) => map[ch]);
}

/** Formát čísla so slovenskými medzerami: 12 345. */
export function formatNumber(n) {
  return new Intl.NumberFormat('sk-SK').format(n);
}

/** Krátka bublinová správa dole na obrazovke. */
export function toast(message, { duration = 2600 } = {}) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  el.style.setProperty('--hide-at', `${duration}ms`);
  box.appendChild(el);
  setTimeout(() => el.remove(), duration + 500);
}

/** Vygeneruje trblietky na pozadí pódia. */
export function initSparkles(count = 36) {
  const host = document.getElementById('sparkles');
  if (!host) return;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.className = 'sparkle';
    s.style.left = `${Math.random() * 100}%`;
    s.style.top = `${Math.random() * 100}%`;
    s.style.setProperty('--dur', `${2 + Math.random() * 4}s`);
    s.style.setProperty('--delay', `${Math.random() * 5}s`);
    const size = 2 + Math.random() * 4;
    s.style.width = s.style.height = `${size}px`;
    frag.appendChild(s);
  }
  host.appendChild(frag);
}

/** Nastaví farbu fandomu ako CSS premennú (ovplyvní pozadie pódia). */
export function applyFandomColor(color) {
  document.documentElement.style.setProperty('--fandom', color);
}
