// =========================================================
// dance.js – Dance Practice: tancuj pred kamerou ako v sále so zrkadlom
//
// Pohľady: menu → (súkromie) → načítanie → pódium → výsledky
//          menu → tréning jedného pohybu
//          menu → choreo tvorca (js/dance/choreo.js)
// Bez kamery (alebo keď model nejde): panáčik tancuje, ona ťuká do rytmu.
//
// Pre testovanie bez kamery: adresa s ?fakepose – "telo" sa vyrobí
// z panáčika (dokonalá tanečníčka). ?debug ukáže čísla uhlov.
// =========================================================

import { getState, update, addFans } from '../store.js';
import { esc, toast, formatNumber } from '../ui/ui.js';
import { beatEngine } from '../audio/beats.js';
import { lightstickHTML } from '../group/lightstick.js';
import { createFigure, figureSVG, mixPoses, joints, REST } from '../dance/figure.js';
import { MOVES, MOVE_BY_ID, moveVariants, scorePose, segmentAngle, hipLean } from '../dance/moves.js';
import { DanceGame, GRADES, COUNT_IN_BEATS, gradeForScore, poseAt } from '../dance/game.js';
import {
  poseSupport, startCamera, stopCamera, cameraErrorMessage, loadPoseModel, PoseTracker, drawSkeleton,
} from '../dance/pose.js';
import {
  allChoreos, getChoreo, selectedChoreo, choreoMoves, moveCount, createChoreo, mountChoreoEditor,
} from '../dance/choreo.js';

const params = new URLSearchParams(location.search);
const FAKE_POSE = params.has('fakepose');
const DEBUG = params.has('debug');

const MIN_BPM = 90;
const MAX_BPM = 130;
const SPEEDS = [
  { id: 'slow', label: '🐢 Spomalené', rate: 0.75 },
  { id: 'normal', label: '🎵 Normálne', rate: 1 },
  { id: 'fast', label: '⚡ Rýchle', rate: 1.2 },
];
const LANE_BEATS = 6; // koľko dôb dopredu vidno padajúce karty

function danceSettings() {
  const d = getState().dance;
  return Object.assign({ speed: 'normal', skeleton: true, privacyOk: false, best: 0, plays: 0 }, d);
}

function clampBpm(bpm) {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm || 110)));
}

export default {
  title: 'Dance Practice 💃',
  mount(el) {
    // ----- Stav obrazovky -----
    const cam = { stream: null, tracker: null, video: null, fake: null };
    let loopId = null;
    let offBeat = null;
    let closed = false;
    let editorCleanup = null;

    const $ = (sel) => el.querySelector(sel);

    function stopLoop() {
      if (editorCleanup) editorCleanup();
      editorCleanup = null;
      if (loopId) cancelAnimationFrame(loopId);
      loopId = null;
      if (offBeat) offBeat();
      offBeat = null;
      beatEngine.stop();
    }

    function releaseCamera() {
      stopCamera(cam.stream, cam.video);
      cam.stream = null;
      cam.tracker = null;
      cam.video = null;
      cam.fake = null;
    }

    // =====================================================
    // MENU
    // =====================================================

    function showMenu() {
      stopLoop();
      releaseCamera();
      const s = danceSettings();
      const support = FAKE_POSE ? { ok: true } : poseSupport();
      const bpm = clampBpm(getState().settings.bpm);
      const current = selectedChoreo();
      const playable = moveCount(current) > 0;

      el.innerHTML = `
        <div class="dance-menu">
          <div class="stack">
          <section class="card stack dance-intro">
            <h2 class="section-title" style="margin:0">💃 Tanečná sála</h2>
            <p class="muted" style="margin:0">Postav sa 1,5 až 3 metre od tabletu, aby ťa kamera videla celú.
              Zhora padajú karty pohybov. Keď karta dopadne na čiaru, sprav pohyb do rytmu!</p>
            ${support.ok ? '' : `<p class="warn-box">📷 ${esc(support.reason)}<br>Zatiaľ môžeš tancovať s ťukaním do rytmu 👆</p>`}

            <div class="field">
              <span class="field-label">Rýchlosť</span>
              <div class="chips" id="speeds">
                ${SPEEDS.map((sp) => `<button class="chip" type="button" data-speed="${sp.id}" aria-pressed="${sp.id === s.speed}">${sp.label}</button>`).join('')}
              </div>
            </div>
            <label class="field">
              <span class="field-label">Tempo: <b id="bpm-label">${bpm}</b> BPM</span>
              <input type="range" id="bpm" min="${MIN_BPM}" max="${MAX_BPM}" step="1" value="${bpm}" aria-label="Tempo v BPM">
            </label>

            <p class="now-dancing">🎬 Tancuješ: <b>${esc(current.name)}</b> · ${moveCount(current)} pohybov</p>
            ${playable ? '' : '<p class="warn-box">Táto choreografia je prázdna. Pridaj do nej pohyby ✏️</p>'}
            <div class="dance-actions">
              <button class="btn" type="button" id="go-camera" ${support.ok && playable ? '' : 'disabled'}>📷 Tancovať s kamerou</button>
              <button class="btn btn-teal" type="button" id="go-tap" ${playable ? '' : 'disabled'}>👆 Bez kamery</button>
            </div>
          </section>

          <section class="card stack">
            <h2 class="section-title" style="margin:0">🎬 Choreografie</h2>
            <div class="choreo-list" id="choreo-list">
              ${allChoreos().map((c) => `
                <div class="choreo-row ${c.id === current.id ? 'current' : ''}">
                  <button class="choreo-pick" type="button" data-pick="${c.id}" aria-pressed="${c.id === current.id}">
                    <span class="choreo-name">${c.id === current.id ? '✅' : '🎵'} ${esc(c.name)}</span>
                    <span class="choreo-meta">${moveCount(c)} pohybov · ${c.bars} taktov${(c.builtIn ? s.best : c.best) ? ` · 🏅 ${formatNumber(c.builtIn ? s.best : c.best)}` : ''}</span>
                  </button>
                  ${c.builtIn
                    ? `<button class="btn btn-ghost btn-small" type="button" data-copy="${c.id}" title="Skopírovať a upraviť">📋 Kópia</button>`
                    : `<button class="btn btn-ghost btn-small" type="button" data-edit="${c.id}" title="Upraviť">✏️ Upraviť</button>`}
                </div>`).join('')}
            </div>
            <button class="btn" type="button" id="new-choreo">➕ Nová choreografia</button>
          </section>
          </div>

          <section class="card">
            <h2 class="section-title">🎯 Tréning pohybov</h2>
            <p class="hint" style="margin-top:0">Ťukni na pohyb a vyskúšaj si ho pred kamerou bez hudby.</p>
            <div class="move-grid">
              ${MOVES.map((m) => `
                <button class="move-card" type="button" data-move="${m.id}" ${support.ok ? '' : 'disabled'}>
                  ${figureSVG(m.poses[0], { className: 'figure mini-fig' })}
                  <span class="move-name">${m.emoji} ${esc(m.name)}</span>
                </button>`).join('')}
            </div>
          </section>
        </div>`;

      $('#speeds').addEventListener('click', (e) => {
        const b = e.target.closest('[data-speed]');
        if (!b) return;
        update((st) => { st.dance.speed = b.dataset.speed; });
        for (const x of el.querySelectorAll('[data-speed]')) x.setAttribute('aria-pressed', String(x === b));
      });
      const slider = $('#bpm');
      slider.addEventListener('input', () => { $('#bpm-label').textContent = slider.value; });
      slider.addEventListener('change', () => { update((st) => { st.dance.bpm = Number(slider.value); st.settings.bpm = Number(slider.value); }); });

      $('#go-camera').addEventListener('click', () => withCamera(() => showStage('camera')));
      $('#go-tap').addEventListener('click', () => showStage('tap'));
      $('#choreo-list').addEventListener('click', (e) => {
        const pick = e.target.closest('[data-pick]');
        const edit = e.target.closest('[data-edit]');
        const copy = e.target.closest('[data-copy]');
        if (pick) {
          update((st) => { st.dance.choreoId = pick.dataset.pick; });
          showMenu();
        } else if (edit) {
          showChoreoEditor(edit.dataset.edit);
        } else if (copy) {
          const id = createChoreo(getChoreo(copy.dataset.copy));
          if (id) showChoreoEditor(id);
        }
      });
      $('#new-choreo').addEventListener('click', () => {
        const id = createChoreo();
        if (id) showChoreoEditor(id);
      });
      el.querySelector('.move-grid').addEventListener('click', (e) => {
        const b = e.target.closest('[data-move]');
        if (b) withCamera(() => showTraining(b.dataset.move));
      });
    }

    // =====================================================
    // CHOREO TVORCA
    // =====================================================

    function showChoreoEditor(id) {
      stopLoop();
      releaseCamera();
      window.scrollTo(0, 0);
      editorCleanup = mountChoreoEditor(el, {
        choreoId: id,
        onBack: showMenu,
        onDance: (cid) => {
          update((st) => { st.dance.choreoId = cid; });
          stopLoop();
          if (FAKE_POSE || poseSupport().ok) withCamera(() => showStage('camera'));
          else showStage('tap');
        },
      });
    }

    // =====================================================
    // SÚKROMIE + ZAPNUTIE KAMERY
    // =====================================================

    /** Pred prvým zapnutím kamery vysvetlí súkromie, potom kameru zapne a spustí `next`. */
    function withCamera(next) {
      if (danceSettings().privacyOk) { openCamera(next); return; }
      el.innerHTML = `
        <section class="card privacy-card">
          <div class="big-emoji" aria-hidden="true">📷🔒</div>
          <h2>Kamera je len pre teba</h2>
          <ul class="privacy-list">
            <li>👀 Kamera ťa vidí <b>len tu v appke</b>, aby spoznala tvoje pohyby.</li>
            <li>🏠 Obraz sa <b>nikam neposiela</b> a nikde sa neukladá.</li>
            <li>📴 Keď odídeš z tanečnej sály, kamera sa sama vypne.</li>
          </ul>
          <p class="muted">Prehliadač sa ťa teraz opýta, či môže zapnúť kameru. Ťukni na <b>Povoliť</b>.</p>
          <div class="row center">
            <button class="btn" type="button" id="privacy-ok">Rozumiem, zapnúť kameru 📷</button>
            <button class="btn btn-ghost" type="button" id="privacy-no">Radšej bez kamery 👆</button>
          </div>
        </section>`;
      $('#privacy-ok').addEventListener('click', () => {
        update((st) => { st.dance.privacyOk = true; });
        openCamera(next);
      });
      $('#privacy-no').addEventListener('click', () => showStage('tap'));
    }

    async function openCamera(next) {
      el.innerHTML = `
        <section class="card loading-card">
          <div class="spinner" aria-hidden="true"></div>
          <p id="load-text">Zapínam kameru…</p>
          <p class="hint">Prvýkrát sa sťahuje tanečný model (asi 15 MB), môže to chvíľu trvať.</p>
        </section>`;
      const video = document.createElement('video');
      video.className = 'cam';
      try {
        if (FAKE_POSE) {
          cam.fake = true;
        } else {
          cam.stream = await startCamera(video);
          if (closed) { stopCamera(cam.stream, video); return; }
          cam.video = video;
          $('#load-text').textContent = 'Načítavam tanečný model… 💃';
          const landmarker = await loadPoseModel();
          if (closed) return;
          cam.tracker = new PoseTracker(video, landmarker);
        }
        next();
      } catch (err) {
        console.error(err);
        if (closed) return;
        const isCamera = !cam.stream && !FAKE_POSE;
        releaseCamera();
        showProblem(isCamera ? cameraErrorMessage(err)
          : 'Tanečný model sa nepodarilo spustiť na tomto zariadení' + (err && err.message ? ` (${err.message})` : '') + '.');
      }
    }

    function showProblem(message) {
      el.innerHTML = `
        <section class="card privacy-card">
          <div class="big-emoji" aria-hidden="true">🙈</div>
          <h2>Kamera sa nezapla</h2>
          <p>${esc(message)}</p>
          <p class="muted">Nevadí, môžeš tancovať s panáčikom a ťukať do rytmu!</p>
          <div class="row center">
            <button class="btn btn-teal" type="button" id="p-tap">👆 Tancovať bez kamery</button>
            <button class="btn btn-ghost" type="button" id="p-back">← Späť</button>
          </div>
        </section>`;
      $('#p-tap').addEventListener('click', () => showStage('tap'));
      $('#p-back').addEventListener('click', showMenu);
    }

    // =====================================================
    // SPOLOČNÉ: pódium s videom, kostrou a panáčikom
    // =====================================================

    function stageMarkup(kind) {
      const ls = getState().group.lightstick;
      return `
        <div class="dance-stage ${kind === 'tap' ? 'tap-mode' : ''}" id="stage">
          <div class="cam-box" id="cam-box"><canvas class="skel" id="skel"></canvas></div>
          <div class="coach" id="coach-box">
            <div id="coach"></div>
            <div class="coach-name" id="coach-name"></div>
          </div>
          <div class="lane" id="lane"><div class="hitline"></div></div>
          <div class="dance-hud">
            <div class="hud-score"><span id="score">0</span><small>skóre</small></div>
            <div class="hud-combo" id="combo"></div>
            ${lightstickHTML(ls, { className: 'dance-ls' })}
          </div>
          <div class="judge" id="judge"></div>
          <div class="countdown" id="countdown"></div>
          <div class="stage-hint" id="stage-hint"></div>
          ${DEBUG ? '<pre class="debug-box" id="debug"></pre>' : ''}
        </div>`;
    }

    /** Vloží video do pódia a nastaví canvas na kostru. */
    function attachVideo() {
      const box = $('#cam-box');
      const canvas = $('#skel');
      if (cam.video) {
        box.insertBefore(cam.video, canvas);
        canvas.width = cam.video.videoWidth || 640;
        canvas.height = cam.video.videoHeight || 480;
      } else {
        canvas.width = 640;
        canvas.height = 480;
      }
      return canvas;
    }

    /** Aktuálne telo: z kamery, alebo pri ?fakepose z panáčika. */
    function readBody(fakePose) {
      if (cam.tracker) {
        cam.tracker.tick();
        return cam.tracker.body;
      }
      if (cam.fake && fakePose) return noisy(joints(fakePose));
      return null;
    }

    function drawCamSkeleton(canvas) {
      const show = danceSettings().skeleton;
      if (cam.tracker && show) drawSkeleton(canvas, cam.tracker.landmarks, { color: '#3ff3e0', glow: getState().group.fandomColor });
      else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }

    function skeletonButton() {
      const on = danceSettings().skeleton;
      return `<button class="chip" type="button" id="skel-toggle" aria-pressed="${on}">🦴 Kostra</button>`;
    }

    function bindSkeletonToggle() {
      const b = $('#skel-toggle');
      if (!b) return;
      b.addEventListener('click', () => {
        const on = !danceSettings().skeleton;
        update((st) => { st.dance.skeleton = on; });
        b.setAttribute('aria-pressed', String(on));
      });
    }

    function showDebug(body) {
      const box = $('#debug');
      if (!box) return;
      if (!body) { box.textContent = 'telo: —'; return; }
      const lines = ['LUA', 'LFA', 'RUA', 'RFA'].map((id) => {
        const r = segmentAngle(body, id);
        return `${id} ${r.angle.toFixed(0).padStart(4)}° ${(r.conf * 100).toFixed(0)}%`;
      });
      lines.push(`lean ${hipLean(body).angle.toFixed(1)}°`);
      box.textContent = lines.join('\n');
    }

    // =====================================================
    // HRA
    // =====================================================

    function showStage(input) {
      stopLoop();
      if (input === 'tap') releaseCamera();
      const s = danceSettings();
      const speed = SPEEDS.find((x) => x.id === s.speed) || SPEEDS[1];
      const bpm = clampBpm(getState().dance.bpm || getState().settings.bpm);

      el.innerHTML = `
        ${stageMarkup(input)}
        <div class="dance-controls">
          ${input === 'tap' ? '<button class="tap-pad dance-tap" type="button" id="tap-pad">Ťukni do rytmu! 👆</button>' : ''}
          <div class="row center">
            <button class="btn" type="button" id="start">▶ 3-2-1 Štart!</button>
            ${input === 'camera' ? skeletonButton() : ''}
            <button class="btn btn-ghost btn-small" type="button" id="to-menu">← Späť</button>
          </div>
        </div>`;

      const canvas = attachVideo();
      bindSkeletonToggle();
      const coach = createFigure($('#coach'), { className: 'figure coach-fig' });
      const lane = $('#lane');
      const judgeEl = $('#judge');
      const countdownEl = $('#countdown');
      const hintEl = $('#stage-hint');
      const lsEl = el.querySelector('.dance-ls');

      // karty v dráhe
      const current = selectedChoreo();
      const choreo = choreoMoves(current);
      let game = null;
      let cards = [];

      function makeCards() {
        lane.querySelectorAll('.note-card').forEach((c) => c.remove());
        cards = game.notes.map((n) => {
          const c = document.createElement('div');
          c.className = 'note-card';
          c.innerHTML = `${figureSVG(n.move.poses[0], { className: 'figure note-fig' })}<span>${n.move.emoji} ${esc(n.move.name)}</span>`;
          lane.appendChild(c);
          return c;
        });
      }

      function flashJudge(grade) {
        judgeEl.textContent = GRADES[grade].label;
        judgeEl.className = `judge show grade-${grade}`;
        void judgeEl.offsetWidth;
        judgeEl.classList.add('pop');
      }

      function updateHud() {
        $('#score').textContent = formatNumber(game.score);
        const combo = $('#combo');
        combo.textContent = game.combo >= 2 ? `${game.combo} combo 🔥` : '';
      }

      // pred štartom: živý obraz s kostrou, panáčik v pokoji
      function idle() {
        const body = readBody(REST);
        drawCamSkeleton(canvas);
        showDebug(body);
        if (input === 'camera' && !FAKE_POSE) {
          hintEl.textContent = body ? '' : 'Postav sa pred kameru, nech ťa vidí celú 🙂';
        }
        loopId = requestAnimationFrame(idle);
      }

      function start() {
        stopLoop();
        game = new DanceGame(choreo, input);
        makeCards();
        updateHud();
        $('#start').disabled = true;
        judgeEl.className = 'judge';
        hintEl.textContent = '';

        beatEngine.setStyle(getState().settings.beatStyle);
        beatEngine.setVolume(getState().settings.volume);
        beatEngine.setBpm(bpm);
        beatEngine.setRate(speed.rate);
        beatEngine.start();

        offBeat = beatEngine.on('beat', ({ beat }) => {
          // odpočítanie 3-2-1 v druhom takte
          const left = COUNT_IN_BEATS - beat;
          if (left >= 1 && left <= 4) {
            countdownEl.textContent = left === 1 ? 'Tancuj! 💜' : String(left - 1);
            countdownEl.className = 'countdown show';
            void countdownEl.offsetWidth;
            countdownEl.classList.add('pop');
          } else if (left <= 0) {
            countdownEl.className = 'countdown';
          }
          if (lsEl) { lsEl.classList.remove('beat'); void lsEl.offsetWidth; lsEl.classList.add('beat'); }
        });

        const frame = () => {
          const pos = beatEngine.getBeatPosition();
          const cp = game.coachPose(pos);
          const shown = mixPoses(cp.from, cp.to, cp.t);
          coach.set(shown);

          // aktívna karta = najbližšia nevyhodnotená
          const active = game.notes.find((n) => !n.grade && pos < n.end);
          $('#coach-name').textContent = active && pos > active.hit - NOTE_LOOKAHEAD ? `${active.move.emoji} ${active.move.name}` : '';

          const body = input === 'camera' ? readBody(shown) : null;
          drawCamSkeleton(canvas);
          showDebug(body);

          for (const r of game.update(pos, body)) {
            flashJudge(r.grade);
            updateHud();
          }

          if (input === 'camera' && !FAKE_POSE && pos > 0) {
            const lost = !cam.tracker.body && performance.now() - cam.tracker.lastSeen > 1200;
            hintEl.textContent = lost ? 'Kamera ťa nevidí – postav sa pred tablet 🙂' : '';
          }

          // padajúce karty: na hitline dopadnú presne na dobu
          game.notes.forEach((n, i) => {
            const c = cards[i];
            const ahead = n.hit - pos;
            if (n.grade || ahead > LANE_BEATS || ahead < -1.2) {
              c.style.display = 'none';
              return;
            }
            c.style.display = '';
            // hitline je v 82 % výšky dráhy
            c.style.top = `${((1 - ahead / LANE_BEATS) * 82).toFixed(2)}%`;
            c.classList.toggle('now', Math.abs(ahead) < 0.6);
          });

          if (pos >= game.endBeat || game.finished && pos > game.endBeat - 1.5) {
            finish(game);
            return;
          }
          loopId = requestAnimationFrame(frame);
        };
        loopId = requestAnimationFrame(frame);
      }

      if (input === 'tap') {
        const pad = $('#tap-pad');
        const onTap = () => {
          beatEngine.ensureContext();
          pad.classList.add('hit');
          setTimeout(() => pad.classList.remove('hit'), 80);
          if (!game || !beatEngine.playing) return;
          const r = game.tap(beatEngine.getBeatPosition());
          if (r) { flashJudge(r.grade); updateHud(); }
        };
        pad.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(); });
        pad.addEventListener('keydown', (e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); onTap(); }
        });
      }

      $('#start').addEventListener('click', start);
      $('#to-menu').addEventListener('click', showMenu);
      coach.set(REST);
      idle();
    }

    const NOTE_LOOKAHEAD = 1.5;

    // =====================================================
    // VÝSLEDKY
    // =====================================================

    function finish(game) {
      stopLoop();
      const ratio = game.maxScore ? game.score / game.maxScore : 0;
      const stars = ratio >= 0.8 ? 3 : ratio >= 0.5 ? 2 : 1;
      const fans = 10 + Math.round(game.score / 100);
      // rekord sa ráta pre každú choreografiu zvlášť
      const current = selectedChoreo();
      const prevBest = current.builtIn ? danceSettings().best : (current.best || 0);
      const newBest = game.score > prevBest;
      addFans(fans);
      update((st) => {
        st.dance.plays = (st.dance.plays || 0) + 1;
        if (!newBest) return;
        if (current.builtIn) st.dance.best = game.score;
        const c = st.choreos.find((x) => x.id === current.id);
        if (c) c.best = game.score;
      });
      const input = game.input;
      const cheer = stars === 3 ? 'Si hviezda pódia! 🌟' : stars === 2 ? 'Super tanec! 💜' : 'Pekný začiatok! Skús ešte raz 💪';

      el.innerHTML = `
        <section class="card results-card">
          <div class="stars" aria-label="${stars} z 3 hviezd">${'⭐'.repeat(stars)}${'<span class="star-off">⭐</span>'.repeat(3 - stars)}</div>
          <h2>${cheer}</h2>
          <p class="muted" style="margin:0">🎬 ${esc(current.name)}</p>
          ${newBest ? '<p class="new-best">🏅 Nový rekord!</p>' : ''}
          <div class="result-score">${formatNumber(game.score)}</div>
          <div class="result-grid">
            <span class="grade-perfect">Perfect <b>${game.counts.perfect}</b></span>
            <span class="grade-great">Great <b>${game.counts.great}</b></span>
            <span class="grade-good">Good <b>${game.counts.good}</b></span>
            <span class="grade-miss">Skoro <b>${game.counts.miss}</b></span>
          </div>
          <p class="muted">Najdlhšie combo: <b>${game.maxCombo}</b></p>
          <p class="fans-won">+${formatNumber(fans)} fanúšikov 💜</p>
          <div class="row center">
            <button class="btn" type="button" id="again">🔁 Ešte raz</button>
            <button class="btn btn-ghost" type="button" id="back">← Menu</button>
          </div>
        </section>`;
      toast(`+${fans} fanúšikov 💜`);
      $('#again').addEventListener('click', () => {
        if (input === 'camera' && (cam.tracker || cam.fake)) showStage('camera');
        else if (input === 'camera') withCamera(() => showStage('camera'));
        else showStage('tap');
      });
      $('#back').addEventListener('click', showMenu);
    }

    // =====================================================
    // TRÉNING JEDNÉHO POHYBU
    // =====================================================

    function showTraining(moveId) {
      stopLoop();
      let move = MOVE_BY_ID[moveId] || MOVES[0];

      el.innerHTML = `
        ${stageMarkup('camera')}
        <div class="dance-controls">
          <div class="meter" id="meter" role="meter" aria-label="Zhoda pohybu" aria-valuemin="0" aria-valuemax="100">
            <div class="meter-fill" id="meter-fill"></div>
            <span class="meter-text" id="meter-text"></span>
          </div>
          <p class="train-hint" id="train-hint"></p>
          <div class="chips train-chips" id="train-moves">
            ${MOVES.map((m) => `<button class="chip" type="button" data-move="${m.id}">${m.emoji} ${esc(m.name)}</button>`).join('')}
          </div>
          <div class="row center">
            ${skeletonButton()}
            <button class="btn btn-ghost btn-small" type="button" id="to-menu">← Späť</button>
          </div>
        </div>`;
      $('#stage').classList.add('training');

      const canvas = attachVideo();
      bindSkeletonToggle();
      const coach = createFigure($('#coach'), { className: 'figure coach-fig' });
      const fill = $('#meter-fill');
      const meterText = $('#meter-text');
      const judgeEl = $('#judge');
      const hintEl = $('#stage-hint');

      let smooth = 0;
      let goodSince = 0;
      let cooldownUntil = 0;
      let perfects = 0;
      let t0 = performance.now();

      function selectMove(id) {
        move = MOVE_BY_ID[id];
        for (const b of el.querySelectorAll('#train-moves [data-move]')) b.setAttribute('aria-pressed', String(b.dataset.move === id));
        $('#coach-name').textContent = `${move.emoji} ${move.name}`;
        $('#train-hint').textContent = move.hint + (move.mirrorOk ? ' (Môžeš ľavou aj pravou rukou.)' : '');
        smooth = 0;
        perfects = 0;
        t0 = performance.now();
      }

      $('#train-moves').addEventListener('click', (e) => {
        const b = e.target.closest('[data-move]');
        if (b) selectMove(b.dataset.move);
      });
      $('#to-menu').addEventListener('click', showMenu);
      selectMove(move.id);

      const frame = () => {
        const now = performance.now();
        // panáčik striedavo ukazuje kľúčové pózy (1 póza za 1,2 s)
        const beatPos = (now - t0) / 1200;
        const frames = [];
        const cycles = move.poses.length === 1 ? 1 : 50;
        for (let c = 0; c < cycles; c++) move.poses.forEach((p, i) => frames.push({ beat: 1 + (c * move.poses.length + i), pose: p }));
        frames.unshift({ beat: -Infinity, pose: REST });
        const cp = poseAt(frames, beatPos);
        const shown = mixPoses(cp.from, cp.to, cp.t);
        coach.set(shown);

        const body = readBody(shown);
        drawCamSkeleton(canvas);
        showDebug(body);

        // najlepšia zhoda s ktoroukoľvek kľúčovou pózou (aj zrkadlovo)
        let best = 0;
        let coverage = 1;
        for (const poses of moveVariants(move)) {
          for (const p of poses) {
            const r = scorePose(body, p);
            if (r.score > best) { best = r.score; coverage = r.coverage; }
          }
        }
        smooth = smooth * 0.75 + best * 0.25;
        const pct = Math.round(smooth * 100);
        fill.style.width = `${pct}%`;
        const grade = gradeForScore(smooth);
        fill.className = `meter-fill grade-${grade}`;
        meterText.textContent = body ? `${pct} %` : '—';

        if (!body && !FAKE_POSE) hintEl.textContent = 'Kamera ťa nevidí – postav sa pred tablet 🙂';
        else if (body && coverage < 0.3) hintEl.textContent = 'Ustúp kúsok ďalej, nech ťa kamera vidí celú 🙂';
        else hintEl.textContent = '';

        // Perfect, keď vydrží v póze aspoň 0,4 s
        if (smooth >= GRADES.perfect.minScore) {
          if (!goodSince) goodSince = now;
          if (now - goodSince > 400 && now > cooldownUntil) {
            perfects++;
            judgeEl.textContent = perfects >= 3 ? 'Perfect! Máš to! 🎉' : 'Perfect! ✨';
            judgeEl.className = 'judge show grade-perfect';
            void judgeEl.offsetWidth;
            judgeEl.classList.add('pop');
            cooldownUntil = now + 1500;
          }
        } else {
          goodSince = 0;
        }
        loopId = requestAnimationFrame(frame);
      };
      loopId = requestAnimationFrame(frame);
    }

    // ----- štart -----
    showMenu();

    return () => {
      closed = true;
      stopLoop();
      releaseCamera();
    };
  },
};

/** Pri ?fakepose pridá malý šum, aby sa testovanie podobalo skutočnej kamere. */
function noisy(body) {
  const out = {};
  for (const k of Object.keys(body)) {
    const p = body[k];
    out[k] = { u: p.u + (Math.random() - 0.5) * 0.08, v: p.v + (Math.random() - 0.5) * 0.08, vis: 0.95 };
  }
  return out;
}
