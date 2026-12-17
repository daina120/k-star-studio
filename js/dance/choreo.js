// =========================================================
// choreo.js – Choreo tvorca: vlastná choreografia z kariet pohybov
//
// Choreografia = časová os taktov, na každom takte jedna karta pohybu
// (alebo prázdny takt = oddych). Ukladá sa do store.choreos.
// Ovládanie je ťukaním (lepšie na tablete ako ťahanie):
// ťukni na takt → ťukni na pohyb → takt sa vyplní a označí sa ďalší.
// =========================================================

import { getState, update } from '../store.js';
import { esc, toast } from '../ui/ui.js';
import { beatEngine } from '../audio/beats.js';
import { MOVES, MOVE_BY_ID } from './moves.js';
import { createFigure, figureSVG, mixPoses, REST } from './figure.js';
import { DanceGame, DEFAULT_CHOREO, COUNT_IN_BEATS, NOTE_SPACING } from './game.js';

export const BAR_OPTIONS = [8, 16, 32];
export const MAX_BARS = 32;
const MAX_CHOREOS = 30;

/** Zabudovaná choreografia – nedá sa zmazať, dá sa skopírovať a upraviť. */
const BUILT_IN = {
  id: 'default',
  name: 'Prvá choreografia',
  builtIn: true,
  bars: DEFAULT_CHOREO.length,
  moves: DEFAULT_CHOREO,
};

export function allChoreos() {
  return [BUILT_IN].concat(getState().choreos);
}

export function getChoreo(id) {
  return allChoreos().find((c) => c.id === id) || null;
}

/** Choreografia vybraná na tancovanie (ak bola zmazaná, zabudovaná). */
export function selectedChoreo() {
  return getChoreo(getState().dance.choreoId) || BUILT_IN;
}

/** Pohyby na takty 0…bars-1 (null = prázdny takt). */
export function choreoMoves(c) {
  const out = [];
  for (let i = 0; i < c.bars; i++) out.push(c.moves[i] && MOVE_BY_ID[c.moves[i]] ? c.moves[i] : null);
  return out;
}

export function moveCount(c) {
  return choreoMoves(c).filter(Boolean).length;
}

function newId() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/** Vytvorí novú choreografiu (prípadne kópiu inej). Vracia id alebo null. */
export function createChoreo(from = null) {
  if (getState().choreos.length >= MAX_CHOREOS) {
    toast(`Najviac ${MAX_CHOREOS} choreografií. Nejakú starú zmaž 🙂`);
    return null;
  }
  const id = newId();
  const n = getState().choreos.length + 1;
  const moves = from ? choreoMoves(from) : [];
  while (moves.length < MAX_BARS) moves.push(null);
  const bars = from ? (BAR_OPTIONS.find((b) => b >= from.bars) || MAX_BARS) : 16;
  update((s) => {
    s.choreos.push({
      id,
      name: from ? `${from.name} (kópia)` : `Moja choreo ${n}`,
      bars,
      moves,
      best: 0,
    });
    s.dance.choreoId = id;
  });
  return id;
}

export function deleteChoreo(id) {
  update((s) => {
    s.choreos = s.choreos.filter((c) => c.id !== id);
    if (s.dance.choreoId === id) s.dance.choreoId = 'default';
  });
}

function editChoreo(id, fn) {
  update((s) => {
    const c = s.choreos.find((x) => x.id === id);
    if (c) fn(c);
  });
}

// ---------- Editor ----------

/**
 * Vykreslí editor choreografie do `el`.
 * onBack() – späť do menu, onDance(id) – tancovať túto choreografiu.
 * Vracia upratovaciu funkciu.
 */
export function mountChoreoEditor(el, { choreoId, onBack, onDance }) {
  const view = { selected: 0, confirmClear: false, confirmDelete: false };
  let previewId = null;
  let offBeat = null;

  const choreo = () => getState().choreos.find((c) => c.id === choreoId);
  if (!choreo()) { onBack(); return () => {}; }

  el.innerHTML = `
    <div class="choreo-editor">
      <section class="card stack">
        <div class="choreo-head">
          <label class="field" style="flex: 1 1 240px;">
            <span class="field-label">Názov choreografie</span>
            <input class="text-input" id="c-name" maxlength="40" autocomplete="off">
          </label>
          <div class="field">
            <span class="field-label">Dĺžka</span>
            <div class="chips" id="c-bars">
              ${BAR_OPTIONS.map((b) => `<button class="chip" type="button" data-bars="${b}">${b} taktov</button>`).join('')}
            </div>
          </div>
        </div>
        <p class="hint" style="margin:0">👆 Ťukni na takt na časovej osi a potom na pohyb dole. Prázdny takt = chvíľka oddychu.</p>
        <div class="timeline" id="c-timeline"></div>
        <div class="row center" id="c-tools">
          <button class="btn btn-ghost btn-small" type="button" id="c-erase">🗑️ Vymazať takt</button>
          <button class="btn btn-ghost btn-small" type="button" id="c-random">🎲 Doplniť náhodne</button>
          <button class="btn btn-ghost btn-small" type="button" id="c-clear">🧹 Vyčistiť všetko</button>
        </div>
      </section>

      <div class="choreo-side">
        <section class="card">
          <h2 class="section-title">Karty pohybov</h2>
          <div class="palette" id="c-palette">
            ${MOVES.map((m) => `
              <button class="move-card" type="button" data-move="${m.id}">
                ${figureSVG(m.poses[0], { className: 'figure mini-fig' })}
                <span class="move-name">${m.emoji} ${esc(m.name)}</span>
              </button>`).join('')}
          </div>
        </section>

        <section class="card stack choreo-preview">
          <div class="preview-stage">
            <div id="c-coach" class="preview-fig"></div>
            <div class="coach-name" id="c-coach-name">Ukážka 👀</div>
          </div>
          <div class="row center">
            <button class="btn btn-teal" type="button" id="c-preview">▶ Ukážka</button>
            <button class="btn" type="button" id="c-dance">💃 Tancovať</button>
          </div>
          <div class="row center">
            <button class="btn btn-ghost btn-small" type="button" id="c-delete">🗑️ Zmazať choreo</button>
            <button class="btn btn-ghost btn-small" type="button" id="c-back">← Hotovo</button>
          </div>
        </section>
      </div>
    </div>`;

  const $ = (sel) => el.querySelector(sel);
  const timeline = $('#c-timeline');
  const coach = createFigure($('#c-coach'), { className: 'figure coach-fig' });
  coach.set(REST);

  // ----- vykreslenie -----

  function renderTimeline(activeSlot = -1) {
    const c = choreo();
    const moves = choreoMoves(c);
    timeline.innerHTML = moves.map((id, i) => {
      const m = id ? MOVE_BY_ID[id] : null;
      const cls = ['slot', m ? 'filled' : 'empty', i === view.selected ? 'selected' : '', i === activeSlot ? 'playing' : '', i % 4 === 0 ? 'bar-start' : ''].join(' ');
      return `<button class="${cls}" type="button" data-slot="${i}" aria-label="Takt ${i + 1}: ${m ? esc(m.name) : 'prázdny'}">
        <span class="slot-num">${i + 1}</span>
        ${m ? `${figureSVG(m.poses[0], { className: 'figure slot-fig' })}<span class="slot-name">${m.emoji} ${esc(m.name)}</span>` : '<span class="slot-plus">+</span>'}
      </button>`;
    }).join('');
  }

  function renderHead() {
    const c = choreo();
    for (const b of el.querySelectorAll('[data-bars]')) b.setAttribute('aria-pressed', String(Number(b.dataset.bars) === c.bars));
    $('#c-dance').disabled = moveCount(c) === 0;
    $('#c-preview').disabled = moveCount(c) === 0 && !previewId;
    $('#c-clear').textContent = view.confirmClear ? '❗ Naozaj vyčistiť?' : '🧹 Vyčistiť všetko';
    $('#c-delete').textContent = view.confirmDelete ? '❗ Naozaj zmazať?' : '🗑️ Zmazať choreo';
  }

  function render() {
    renderTimeline();
    renderHead();
  }

  function resetConfirms() {
    view.confirmClear = false;
    view.confirmDelete = false;
  }

  // ----- úpravy -----

  const nameInput = $('#c-name');
  nameInput.value = choreo().name;
  nameInput.addEventListener('input', () => {
    editChoreo(choreoId, (c) => { c.name = nameInput.value; });
  });
  nameInput.addEventListener('blur', () => {
    if (!nameInput.value.trim()) {
      nameInput.value = 'Moja choreo';
      editChoreo(choreoId, (c) => { c.name = nameInput.value; });
    }
  });

  $('#c-bars').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bars]');
    if (!b) return;
    stopPreview();
    // pohyby za koncom sa nemažú – keď dĺžku zase zväčší, vrátia sa
    editChoreo(choreoId, (c) => { c.bars = Number(b.dataset.bars); });
    view.selected = Math.min(view.selected, choreo().bars - 1);
    resetConfirms();
    render();
  });

  timeline.addEventListener('click', (e) => {
    const b = e.target.closest('[data-slot]');
    if (!b) return;
    stopPreview();
    view.selected = Number(b.dataset.slot);
    resetConfirms();
    render();
    const id = choreoMoves(choreo())[view.selected];
    if (id) coach.set(MOVE_BY_ID[id].poses[0]);
  });

  $('#c-palette').addEventListener('click', (e) => {
    const b = e.target.closest('[data-move]');
    if (!b) return;
    stopPreview();
    const id = b.dataset.move;
    const slot = view.selected;
    editChoreo(choreoId, (c) => { c.moves[slot] = id; });
    coach.set(MOVE_BY_ID[id].poses[0]);
    $('#c-coach-name').textContent = `${MOVE_BY_ID[id].emoji} ${MOVE_BY_ID[id].name}`;
    // posun na ďalší takt, aby sa dalo rýchlo skladať za sebou
    view.selected = Math.min(slot + 1, choreo().bars - 1);
    resetConfirms();
    render();
    const next = timeline.querySelector(`[data-slot="${view.selected}"]`);
    if (next && next.scrollIntoView) next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });

  $('#c-erase').addEventListener('click', () => {
    stopPreview();
    editChoreo(choreoId, (c) => { c.moves[view.selected] = null; });
    resetConfirms();
    render();
  });

  $('#c-random').addEventListener('click', () => {
    stopPreview();
    editChoreo(choreoId, (c) => {
      for (let i = 0; i < c.bars; i++) {
        if (c.moves[i] && MOVE_BY_ID[c.moves[i]]) continue;
        let pick;
        do { pick = MOVES[Math.floor(Math.random() * MOVES.length)].id; } while (pick === c.moves[i - 1]);
        c.moves[i] = pick;
      }
    });
    resetConfirms();
    render();
    toast('Prázdne takty sú doplnené 🎲');
  });

  $('#c-clear').addEventListener('click', () => {
    stopPreview();
    if (!view.confirmClear) { view.confirmClear = true; view.confirmDelete = false; renderHead(); return; }
    editChoreo(choreoId, (c) => { c.moves = c.moves.map(() => null); });
    view.selected = 0;
    resetConfirms();
    render();
  });

  $('#c-delete').addEventListener('click', () => {
    if (!view.confirmDelete) { view.confirmDelete = true; view.confirmClear = false; renderHead(); return; }
    stopPreview();
    const name = choreo().name;
    deleteChoreo(choreoId);
    toast(`Choreografia „${name}“ je zmazaná`);
    onBack();
  });

  $('#c-back').addEventListener('click', () => { stopPreview(); onBack(); });
  $('#c-dance').addEventListener('click', () => { stopPreview(); onDance(choreoId); });

  // ----- ukážka: panáčik zatancuje celú choreografiu do beatu -----

  function stopPreview() {
    if (previewId) cancelAnimationFrame(previewId);
    previewId = null;
    if (offBeat) offBeat();
    offBeat = null;
    beatEngine.stop();
    const btn = $('#c-preview');
    if (btn) btn.textContent = '▶ Ukážka';
    renderTimeline();
  }

  function startPreview() {
    const c = choreo();
    const game = new DanceGame(choreoMoves(c), 'tap');
    const st = getState();
    beatEngine.setStyle(st.settings.beatStyle);
    beatEngine.setVolume(st.settings.volume);
    beatEngine.setBpm(Math.min(130, Math.max(90, st.dance.bpm || 110)));
    beatEngine.setRate(1);
    beatEngine.start();
    $('#c-preview').textContent = '⏹ Stop';
    // na menšej obrazovke je panáčik pod kartami – posunieme ho do zorného poľa
    const box = el.querySelector('.choreo-preview');
    if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    // ukážka začína dobu pred prvým taktom (bez odpočítavania)
    const offset = COUNT_IN_BEATS - 1;
    let lastSlot = -1;
    const nameEl = $('#c-coach-name');
    const frame = () => {
      const pos = beatEngine.getBeatPosition() + offset;
      const cp = game.coachPose(pos);
      coach.set(mixPoses(cp.from, cp.to, cp.t));
      const slot = Math.floor((pos - COUNT_IN_BEATS + NOTE_SPACING / 2) / NOTE_SPACING);
      if (slot !== lastSlot && slot >= 0 && slot < c.bars) {
        lastSlot = slot;
        renderTimeline(slot);
        const id = choreoMoves(c)[slot];
        nameEl.textContent = id ? `${MOVE_BY_ID[id].emoji} ${MOVE_BY_ID[id].name}` : '😌 oddych';
        const cur = timeline.querySelector(`[data-slot="${slot}"]`);
        if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      if (pos >= COUNT_IN_BEATS + c.bars * NOTE_SPACING) {
        stopPreview();
        coach.set(REST);
        nameEl.textContent = 'Ukážka 👀';
        return;
      }
      previewId = requestAnimationFrame(frame);
    };
    previewId = requestAnimationFrame(frame);
  }

  $('#c-preview').addEventListener('click', () => {
    if (previewId) stopPreview(); else startPreview();
  });

  render();

  return () => {
    if (previewId) cancelAnimationFrame(previewId);
    if (offBeat) offBeat();
    beatEngine.stop();
  };
}
