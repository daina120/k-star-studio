// =========================================================
// main.js – inicializácia appky a navigácia medzi obrazovkami
//
// Navigácia cez hash v URL (#/dance, #/group…), takže funguje
// tlačidlo Späť v prehliadači aj na tablete a netreba server s routovaním.
// Každá obrazovka je modul s { title, mount(el) } a mount vracia
// upratovaciu funkciu (zastaví beat, kameru a pod.).
// =========================================================

import { getState, subscribe } from './store.js';
import { initSparkles, applyFandomColor, formatNumber } from './ui/ui.js';
import { beatEngine } from './audio/beats.js';
import homeScreen from './screens/home.js';
import beatLabScreen from './screens/beatlab.js';
import groupScreen from './screens/group.js';
import { comingSoon } from './screens/placeholder.js';

const ROUTES = {
  home: homeScreen,
  group: groupScreen,
  dance: comingSoon({
    title: 'Dance Practice',
    emoji: '💃',
    text: 'Tancuj pred kamerou ako v tanečnej sále so zrkadlom a zbieraj Perfect a combo!',
    phase: 3,
  }),
  vocal: comingSoon({
    title: 'Vocal Studio',
    emoji: '🎤',
    text: 'Spievaj melódie, traf svietiacu bodku a nahraj sa s efektmi.',
    phase: 5,
  }),
  show: comingSoon({
    title: 'Comeback Show',
    emoji: '🏆',
    text: 'Veľké vystúpenie na pódiu, more lightstickov, ocenenia a photocards.',
    phase: 6,
  }),
  beats: beatLabScreen,
};

const screenEl = document.getElementById('screen');
const topbar = document.getElementById('topbar');
const topbarTitle = document.getElementById('topbar-title');
const topbarFans = document.getElementById('topbar-fans');

let cleanup = null;
let lastFans = getState().fans;

function currentRoute() {
  const id = location.hash.replace(/^#\/?/, '') || 'home';
  return ROUTES[id] ? id : 'home';
}

function render() {
  // upratanie predošlej obrazovky
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  beatEngine.stop();

  const id = currentRoute();
  const screen = ROUTES[id];

  topbar.hidden = id === 'home';
  topbarTitle.textContent = screen.title;
  document.title = id === 'home' ? 'K-Star Studio' : `${screen.title} · K-Star Studio`;

  screenEl.innerHTML = '';
  // reštart vstupnej animácie
  screenEl.style.animation = 'none';
  void screenEl.offsetWidth;
  screenEl.style.animation = '';

  cleanup = screen.mount(screenEl);
  window.scrollTo(0, 0);
  screenEl.focus({ preventScroll: true });
}

/** Prejde na obrazovku podľa id (napr. 'dance'). */
export function navigate(id) {
  const target = id === 'home' ? '#/' : `#/${id}`;
  if (location.hash === target) render(); else location.hash = target;
}

function updateFans(state) {
  topbarFans.textContent = `💜 ${formatNumber(state.fans)}`;
  if (state.fans !== lastFans) {
    topbarFans.classList.remove('bump');
    void topbarFans.offsetWidth;
    topbarFans.classList.add('bump');
    lastFans = state.fans;
  }
  applyFandomColor(state.group.fandomColor);
}

// ---------- Štart ----------

document.getElementById('btn-back').addEventListener('click', () => navigate('home'));

// Akékoľvek tlačidlo s data-route="..." prepne obrazovku
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-route]');
  if (btn) navigate(btn.dataset.route);
});

window.addEventListener('hashchange', render);
subscribe(updateFans);

initSparkles();
updateFans(getState());
render();

// Service worker – offline režim a inštalácia na plochu
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((err) => console.warn('Service worker sa nepodarilo zaregistrovať.', err));
  });
}
