// =========================================================
// rewards.js – ocenenia (Rookie of the Year, Bonsang, Daesang…)
// a photocards členov skupiny ako zbierka.
// =========================================================

import { getState, update, todayKey } from '../store.js';
import { esc } from '../ui/ui.js';
import { avatarSVG } from '../group/avatar.js';
import { lightstickHTML } from '../group/lightstick.js';
import { POSITIONS } from '../screens/group.js';

// ---------- Ocenenia ----------

/**
 * Každé ocenenie má podmienku `check(ctx)`, kde ctx = {
 *   state, show: výsledok práve skončeného vystúpenia alebo null }.
 * show = { ratio 0…1, notes počet pohybov, maxCombo }.
 */
export const AWARDS = [
  {
    id: 'rookie', name: 'Rookie of the Year', emoji: '🌱', fans: 50,
    how: 'Odohraj prvé vystúpenie na Comeback Show.',
    check: ({ show }) => !!show,
  },
  {
    id: 'bonsang', name: 'Bonsang', emoji: '🏅', fans: 150,
    how: 'Vystúpenie aspoň na ⭐⭐ (polovica maximálneho skóre).',
    check: ({ show }) => !!show && show.ratio >= 0.5,
  },
  {
    id: 'daesang', name: 'Daesang', emoji: '🏆', fans: 500,
    how: 'Hlavná cena! Vystúpenie na ⭐⭐⭐ s aspoň 8 pohybmi.',
    check: ({ show }) => !!show && show.ratio >= 0.8 && show.notes >= 8,
  },
  {
    id: 'best_performance', name: 'Best Performance', emoji: '💃', fans: 100,
    how: 'Combo aspoň 10 v jednom vystúpení.',
    check: ({ show }) => !!show && show.maxCombo >= 10,
  },
  {
    id: 'best_vocal', name: 'Best Vocal', emoji: '🎤', fans: 100,
    how: 'Zaspievaj niektorú melódiu vo Vocal Studiu aspoň na 80 %.',
    check: ({ state }) => Object.keys(state.vocal.best || {}).some((k) => state.vocal.best[k] >= 80),
  },
  {
    id: 'fans_choice', name: "Fan's Choice", emoji: '💜', fans: 100,
    how: 'Získaj aspoň 1 000 fanúšikov.',
    check: ({ state }) => state.fans >= 1000,
  },
];

export const AWARD_BY_ID = {};
for (const a of AWARDS) AWARD_BY_ID[a.id] = a;

export function hasAward(id) {
  return getState().awards.some((a) => a.id === id);
}

/**
 * Skontroluje ocenenia a nové uloží (aj s bonusom fanúšikov).
 * Vracia zoznam nových ocenení.
 */
export function claimAwards(show = null) {
  let all = [];
  // opakujeme: bonus fanúšikov za jedno ocenenie môže odomknúť ďalšie (Fan's Choice)
  for (;;) {
    const state = getState();
    const fresh = AWARDS.filter((a) => !hasAward(a.id) && a.check({ state, show }));
    if (!fresh.length) return all;
    update((s) => {
      for (const a of fresh) {
        s.awards.push({ id: a.id, date: todayKey() });
        s.fans += a.fans;
      }
    });
    all = all.concat(fresh);
  }
}

// ---------- Photocards ----------

const THEMES = ['pink', 'purple', 'teal', 'sunset', 'night', 'mint'];
const STICKERS = ['💜', '⭐', '🌸', '🎀', '✨', '🍓', '🐰', '🌈', '💫', '🦋'];

export const RARITIES = {
  normal: { label: 'Bežná', emoji: '' },
  shiny: { label: 'Trblietavá', emoji: '✨' },
  special: { label: 'Špeciálna', emoji: '🌟' },
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/**
 * Vytiahne náhodné photocards členov (počet `count`). Avatar sa uloží
 * ako kópia, takže karta ostane taká, aká bola na vystúpení.
 * @param {object} outfitOverride – { outfit, outfitColor } z vystúpenia alebo null
 * @param {number} stars – 3 hviezdy = väčšia šanca na vzácnu kartu
 */
export function drawPhotocards(count, { outfitOverride = null, stars = 1, showNo = 0 } = {}) {
  const members = getState().group.members;
  if (!members.length) return [];
  const cards = [];
  for (let i = 0; i < count; i++) {
    const m = pick(members);
    const roll = Math.random();
    const special = stars >= 3 ? 0.12 : 0.05;
    const shiny = stars >= 2 ? 0.35 : 0.22;
    const rarity = roll < special ? 'special' : roll < special + shiny ? 'shiny' : 'normal';
    cards.push({
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      memberId: m.id,
      name: m.name && m.name.trim() ? m.name.trim() : 'Bez mena',
      positions: (m.positions || []).slice(),
      avatar: Object.assign({}, m.avatar, outfitOverride || {}),
      theme: pick(THEMES),
      sticker: pick(STICKERS),
      rarity,
      date: todayKey(),
      showNo,
    });
  }
  update((s) => { s.photocards = s.photocards.concat(cards); });
  return cards;
}

function prettyDate(key) {
  const [y, m, d] = String(key || '').split('-');
  return y ? `${Number(d)}. ${Number(m)}. ${y}` : '';
}

/** HTML karty: predná strana (avatar) a zadná (info). Otočenie cez triedu .flipped. */
export function photocardHTML(card, { className = '', back = true, style = '' } = {}) {
  const group = getState().group;
  const pos = (card.positions || [])
    .map((id) => POSITIONS.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => `${p.emoji} ${p.label}`)
    .join(' · ');
  const r = RARITIES[card.rarity] || RARITIES.normal;
  return `<div class="photocard theme-${card.theme} rarity-${card.rarity} ${className}" data-card="${card.id}"${style ? ` style="${style}"` : ''}>
    <div class="pc-inner">
      <div class="pc-front">
        <span class="pc-sticker" aria-hidden="true">${card.sticker}</span>
        ${r.emoji ? `<span class="pc-rarity" title="${r.label}">${r.emoji}</span>` : ''}
        <div class="pc-avatar">${avatarSVG(card.avatar, { className: 'avatar' })}</div>
        <div class="pc-name">${esc(card.name)}</div>
        ${pos ? `<div class="pc-pos">${esc(pos)}</div>` : ''}
      </div>
      ${back ? `
      <div class="pc-back">
        <div class="pc-group">${esc(group.name)}</div>
        ${lightstickHTML(group.lightstick, { className: 'pc-ls' })}
        <div class="pc-info">${esc(card.name)}<br>
          ${card.showNo ? `Comeback Show #${card.showNo}<br>` : ''}${prettyDate(card.date)}<br>
          ${r.label} karta ${r.emoji}</div>
        <div class="pc-fandom">💜 ${esc(group.fandomName)}</div>
      </div>` : ''}
    </div>
  </div>`;
}
