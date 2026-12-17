// =========================================================
// show.js – Comeback Show: veľké vystúpenie skupiny na pódiu
//
// Vyberie choreografiu + beat + outfit → tancuje (kamera alebo ťukanie)
// pred publikom s lightstickmi vo farbe fandomu → fan chant s menami
// členov → fanúšikovia, ocenenia a photocards do zbierky.
// =========================================================

import { getState, update, addFans } from '../store.js';
import { esc, toast, formatNumber } from '../ui/ui.js';
import { beatEngine, BEAT_STYLES } from '../audio/beats.js';
import { avatarSVG, OUTFITS, OUTFIT_COLORS } from '../group/avatar.js';
import { lightstickHTML } from '../group/lightstick.js';
import { createFigure, figureSVG, mixPoses, REST } from '../dance/figure.js';
import { DanceGame, GRADES, COUNT_IN_BEATS } from '../dance/game.js';
import { poseSupport, drawSkeleton } from '../dance/pose.js';
import { FAKE_POSE, newCam, releaseCam, readCamBody, cameraFlow, camReady } from '../dance/camera.js';
import { allChoreos, getChoreo, choreoMoves, moveCount } from '../dance/choreo.js';
import {
  AWARDS, claimAwards, drawPhotocards, photocardHTML, RARITIES,
} from '../show/rewards.js';

const TABS = [
  { id: 'stage', label: '🎤 Vystúpenie' },
  { id: 'cards', label: '🃏 Photocards' },
  { id: 'awards', label: '🏆 Ocenenia' },
];
const LANE_BEATS = 6;
const CROWD_SIZE = 18;
const CHANT_BEATS = 2; // koľko dôb trvá jedno meno vo fan chante

function showSettings() {
  return Object.assign({ choreoId: 'default', beatStyle: '', outfit: 'own', outfitColor: '#ff6ec7', count: 0, best: 0 }, getState().show);
}

function showChoreo() {
  const s = showSettings();
  const c = getChoreo(s.choreoId);
  return c && moveCount(c) ? c : allChoreos()[0];
}

function outfitOverride() {
  const s = showSettings();
  return s.outfit === 'own' ? null : { outfit: s.outfit, outfitColor: s.outfitColor };
}

function stageAvatar(member) {
  return Object.assign({}, member.avatar, outfitOverride() || {});
}

function memberName(m) {
  return m.name && m.name.trim() ? m.name.trim() : 'Bez mena';
}

export default {
  title: 'Comeback Show 🏆',
  mount(el) {
    const view = { tab: 'stage', cardFilter: 'all' };
    const cam = newCam();
    let loopId = null;
    let offBeat = null;
    let closed = false;

    el.innerHTML = `
      <div class="tabs" role="tablist" id="show-tabs">
        ${TABS.map((t) => `<button class="chip" type="button" role="tab" data-tab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div id="show-body"></div>`;
    const body = el.querySelector('#show-body');
    const tabs = el.querySelector('#show-tabs');
    const $ = (sel) => el.querySelector(sel);

    tabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      view.tab = b.dataset.tab;
      render();
    });

    function stopLoop() {
      if (loopId) cancelAnimationFrame(loopId);
      loopId = null;
      if (offBeat) offBeat();
      offBeat = null;
      beatEngine.stop();
    }

    function render() {
      stopLoop();
      tabs.hidden = false;
      const count = getState().photocards.length;
      for (const b of tabs.querySelectorAll('[data-tab]')) {
        b.setAttribute('aria-pressed', String(b.dataset.tab === view.tab));
        b.setAttribute('aria-selected', String(b.dataset.tab === view.tab));
        if (b.dataset.tab === 'cards') b.textContent = `🃏 Photocards${count ? ` (${count})` : ''}`;
      }
      if (view.tab === 'stage') { renderSetup(); return; }
      releaseCam(cam);
      if (view.tab === 'cards') renderCards(); else renderAwards();
    }

    // =====================================================
    // NASTAVENIE VYSTÚPENIA
    // =====================================================

    function renderSetup() {
      const st = getState();
      const members = st.group.members;
      if (!members.length) {
        body.innerHTML = `
          <section class="card soon">
            <div class="big-emoji" aria-hidden="true">👯‍♀️</div>
            <h2>Najprv si založ skupinu</h2>
            <p class="muted">Na Comeback Show vystupuje tvoja skupina. Vytvor si aspoň jedného člena v Mojej skupine.</p>
            <button class="btn" type="button" data-route="group">👯‍♀️ Moja skupina</button>
          </section>`;
        return;
      }
      const s = showSettings();
      const choreo = showChoreo();
      const beatStyle = s.beatStyle && BEAT_STYLES[s.beatStyle] ? s.beatStyle : st.settings.beatStyle;
      const support = FAKE_POSE ? { ok: true } : poseSupport();

      body.innerHTML = `
        <div class="show-setup">
          <section class="card show-preview" style="--fandom: ${st.group.fandomColor}">
            <p class="kicker">✦ Comeback Show #${s.count + 1} ✦</p>
            <h2 class="neon-title">${esc(st.group.name)}</h2>
            <div class="show-lineup" id="lineup">
              ${members.map((m) => `<div class="lineup-member">${avatarSVG(stageAvatar(m), { className: 'avatar' })}<span>${esc(memberName(m))}</span></div>`).join('')}
            </div>
            <div class="dance-actions">
              <button class="btn" type="button" id="go-camera" ${support.ok ? '' : 'disabled'}>📷 Vystúpiť s kamerou</button>
              <button class="btn btn-teal" type="button" id="go-tap">👆 Bez kamery</button>
            </div>
            ${support.ok ? '' : `<p class="warn-box">📷 ${esc(support.reason)}</p>`}
            ${s.best ? `<p class="best-line">🏅 Najlepšie vystúpenie: <b>${formatNumber(s.best)}</b></p>` : ''}
          </section>

          <section class="card stack">
            <div class="field">
              <span class="field-label">🎬 Choreografia</span>
              <div class="chips" id="pick-choreo">
                ${allChoreos().filter((c) => moveCount(c)).map((c) => `
                  <button class="chip" type="button" data-choreo="${c.id}" aria-pressed="${c.id === choreo.id}">${esc(c.name)} <small>· ${moveCount(c)}</small></button>`).join('')}
              </div>
            </div>
            <div class="field">
              <span class="field-label">🎧 Beat</span>
              <div class="chips" id="pick-beat">
                ${Object.keys(BEAT_STYLES).map((id) => `
                  <button class="chip" type="button" data-beat="${id}" aria-pressed="${id === beatStyle}">${BEAT_STYLES[id].emoji} ${BEAT_STYLES[id].label}</button>`).join('')}
              </div>
            </div>
            <div class="field">
              <span class="field-label">👗 Pódiový outfit</span>
              <div class="chips" id="pick-outfit">
                <button class="chip" type="button" data-outfit="own" aria-pressed="${s.outfit === 'own'}">🪞 Vlastné outfity</button>
                ${OUTFITS.map((o) => `<button class="chip" type="button" data-outfit="${o.id}" aria-pressed="${o.id === s.outfit}">${o.label}</button>`).join('')}
              </div>
              <div class="swatches" id="pick-color" ${s.outfit === 'own' ? 'hidden' : ''}>
                ${OUTFIT_COLORS.map((c) => `<button class="swatch" type="button" data-color="${c}" style="--c:${c}" aria-label="Farba ${c}" aria-pressed="${c === s.outfitColor}"></button>`).join('')}
              </div>
            </div>
          </section>
        </div>`;

      const choose = (sel, attr, fn) => {
        $(sel).addEventListener('click', (e) => {
          const b = e.target.closest(`[${attr}]`);
          if (!b) return;
          update((x) => fn(x, b.getAttribute(attr)));
          renderSetup();
        });
      };
      choose('#pick-choreo', 'data-choreo', (x, v) => { x.show.choreoId = v; });
      choose('#pick-beat', 'data-beat', (x, v) => { x.show.beatStyle = v; });
      choose('#pick-outfit', 'data-outfit', (x, v) => { x.show.outfit = v; });
      choose('#pick-color', 'data-color', (x, v) => { x.show.outfitColor = v; });

      $('#go-camera').addEventListener('click', () => {
        tabs.hidden = true;
        cameraFlow(body, cam, {
          isClosed: () => closed,
          onReady: () => showStage('camera'),
          onTap: () => showStage('tap'),
          onBack: () => { tabs.hidden = false; renderSetup(); },
          leaveText: 'Keď odídeš z Comeback Show, kamera sa sama vypne.',
        });
      });
      $('#go-tap').addEventListener('click', () => { releaseCam(cam); showStage('tap'); });
    }

    // =====================================================
    // PÓDIUM
    // =====================================================

    function showStage(input) {
      stopLoop();
      tabs.hidden = true;
      window.scrollTo(0, 0);
      const st = getState();
      const group = st.group;
      const choreo = showChoreo();
      const s = showSettings();
      const beatStyle = s.beatStyle && BEAT_STYLES[s.beatStyle] ? s.beatStyle : st.settings.beatStyle;
      const bpm = Math.min(130, Math.max(90, st.dance.bpm || 110));
      const crowd = [];
      for (let i = 0; i < CROWD_SIZE; i++) {
        crowd.push(`<span class="crowd-fan" style="--i:${i}; --x:${(i + 0.5) / CROWD_SIZE * 100}%; --row:${i % 2}">${lightstickHTML(group.lightstick, { className: 'crowd-ls' })}</span>`);
      }

      body.innerHTML = `
        <div class="show-stage ${input === 'tap' ? 'tap-mode' : ''}" id="stage" style="--fandom: ${group.fandomColor}">
          <div class="spots" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
          <div class="show-title">${esc(group.name)}</div>
          <div class="show-members" id="members">
            ${group.members.map((m, i) => `<div class="show-member" style="--d:${i}">${avatarSVG(stageAvatar(m), { className: 'avatar' })}</div>`).join('')}
          </div>
          <div class="crowd" id="crowd" aria-hidden="true">${crowd.join('')}</div>
          ${input === 'camera' && cam.video ? '<div class="pip"><div class="cam-box" id="cam-box"><canvas class="skel" id="skel"></canvas></div></div>' : ''}
          <div class="coach show-coach"><div id="coach"></div><div class="coach-name" id="coach-name"></div></div>
          <div class="lane" id="lane"><div class="hitline"></div></div>
          <div class="dance-hud">
            <div class="hud-score"><span id="score">0</span><small>skóre</small></div>
            <div class="hud-combo" id="combo"></div>
          </div>
          <div class="judge" id="judge"></div>
          <div class="countdown" id="countdown"></div>
          <div class="chant" id="chant"></div>
          <div class="stage-hint" id="stage-hint"></div>
        </div>
        <div class="dance-controls">
          ${input === 'tap' ? '<button class="tap-pad dance-tap" type="button" id="tap-pad">Ťukni do rytmu! 👆</button>' : ''}
          <div class="row center">
            <button class="btn" type="button" id="start">🎤 3-2-1 Na pódium!</button>
            <button class="btn btn-ghost btn-small" type="button" id="to-setup">← Späť</button>
          </div>
        </div>`;

      const stage = $('#stage');
      const coach = createFigure($('#coach'), { className: 'figure coach-fig' });
      coach.set(REST);
      const lane = $('#lane');
      const judgeEl = $('#judge');
      const countdownEl = $('#countdown');
      const chantEl = $('#chant');
      const hintEl = $('#stage-hint');
      const membersEl = $('#members');
      let canvas = null;

      if (input === 'camera' && cam.video) {
        canvas = $('#skel');
        $('#cam-box').insertBefore(cam.video, canvas);
        canvas.width = cam.video.videoWidth || 640;
        canvas.height = cam.video.videoHeight || 480;
      }

      const drawSkel = () => {
        if (canvas && cam.tracker && getState().dance.skeleton) {
          drawSkeleton(canvas, cam.tracker.landmarks, { color: '#3ff3e0', glow: group.fandomColor });
        }
      };

      // pred štartom: náhľad kamery
      const idle = () => {
        if (input === 'camera') {
          const b = readCamBody(cam, REST);
          drawSkel();
          if (!FAKE_POSE) hintEl.textContent = b ? '' : 'Postav sa pred kameru, nech ťa vidí celú 🙂';
        }
        loopId = requestAnimationFrame(idle);
      };

      $('#to-setup').addEventListener('click', () => { stopLoop(); releaseCam(cam); render(); });

      let game = null;
      let cards = [];

      function flashJudge(grade) {
        judgeEl.textContent = GRADES[grade].label;
        judgeEl.className = `judge show grade-${grade}`;
        void judgeEl.offsetWidth;
        judgeEl.classList.add('pop');
      }

      function updateHud() {
        $('#score').textContent = formatNumber(game.score);
        $('#combo').textContent = game.combo >= 2 ? `${game.combo} combo 🔥` : '';
        // publikum je hlasnejšie pri combe
        stage.classList.toggle('hype', game.combo >= 5);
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

      $('#start').addEventListener('click', () => {
        stopLoop();
        $('#start').disabled = true;
        game = new DanceGame(choreoMoves(choreo), input);
        lane.querySelectorAll('.note-card').forEach((c) => c.remove());
        cards = game.notes.map((n) => {
          const c = document.createElement('div');
          c.className = 'note-card';
          c.innerHTML = `${figureSVG(n.move.poses[0], { className: 'figure note-fig' })}<span>${n.move.emoji} ${esc(n.move.name)}</span>`;
          lane.appendChild(c);
          return c;
        });
        updateHud();

        // fan chant: mená členov, potom skupina a fandom
        const chant = group.members.map(memberName).concat([group.name, `💜 ${group.fandomName}!`]);
        const chantStart = game.endBeat + 1;
        const chantEnd = chantStart + chant.length * CHANT_BEATS + 2;
        let chantShown = -1;
        let cheered = false;

        beatEngine.setStyle(beatStyle);
        beatEngine.setVolume(st.settings.volume);
        beatEngine.setBpm(bpm);
        beatEngine.setRate(1);
        beatEngine.start();
        crowdCheer(0.6, 0.15);

        offBeat = beatEngine.on('beat', ({ beat, beatInBar }) => {
          const left = COUNT_IN_BEATS - beat;
          if (left >= 1 && left <= 4) {
            countdownEl.textContent = left === 1 ? 'Show time! 💜' : String(left - 1);
            countdownEl.className = 'countdown show';
            void countdownEl.offsetWidth;
            countdownEl.classList.add('pop');
          } else if (left <= 0) {
            countdownEl.className = 'countdown';
          }
          // členovia a publikum do rytmu
          membersEl.classList.remove('hop-l', 'hop-r');
          void membersEl.offsetWidth;
          membersEl.classList.add(beat % 2 ? 'hop-r' : 'hop-l');
          stage.classList.toggle('downbeat', beatInBar === 0);
          stage.style.setProperty('--beat-ms', `${Math.round(60000 / beatEngine.effectiveBpm)}ms`);
        });

        const frame = () => {
          const pos = beatEngine.getBeatPosition();

          if (pos < game.endBeat) {
            const cp = game.coachPose(pos);
            const shown = mixPoses(cp.from, cp.to, cp.t);
            coach.set(shown);
            const active = game.notes.find((n) => !n.grade && pos < n.end);
            $('#coach-name').textContent = active && pos > active.hit - 1.5 ? `${active.move.emoji} ${active.move.name}` : '';
            const body2 = input === 'camera' ? readCamBody(cam, shown) : null;
            drawSkel();
            for (const r of game.update(pos, body2)) { flashJudge(r.grade); updateHud(); }
            if (input === 'camera' && !FAKE_POSE && cam.tracker && pos > 0) {
              const lost = !cam.tracker.body && performance.now() - cam.tracker.lastSeen > 1200;
              hintEl.textContent = lost ? 'Kamera ťa nevidí – postav sa pred tablet 🙂' : '';
            }
            game.notes.forEach((n, i) => {
              const c = cards[i];
              const ahead = n.hit - pos;
              if (n.grade || ahead > LANE_BEATS || ahead < -1.2) { c.style.display = 'none'; return; }
              c.style.display = '';
              c.style.top = `${((1 - ahead / LANE_BEATS) * 82).toFixed(2)}%`;
              c.classList.toggle('now', Math.abs(ahead) < 0.6);
            });
          } else {
            // ---- fan chant ----
            if (!stage.classList.contains('chanting')) {
              stage.classList.add('chanting');
              coach.set(REST);
              $('#coach-name').textContent = '';
              hintEl.textContent = '';
            }
            const idx = Math.floor((pos - chantStart) / CHANT_BEATS);
            if (!cheered && pos >= chantStart - 0.5) { cheered = true; crowdCheer(chant.length * CHANT_BEATS * 60 / beatEngine.effectiveBpm, 0.22); }
            if (idx >= 0 && idx < chant.length && idx !== chantShown) {
              chantShown = idx;
              chantEl.textContent = chant[idx];
              chantEl.className = `chant show ${idx >= group.members.length ? 'big' : ''}`;
              void chantEl.offsetWidth;
              chantEl.classList.add('pop');
              // zvýraznený člen, ktorého meno fanúšikovia práve volajú
              membersEl.querySelectorAll('.show-member').forEach((m, i) => m.classList.toggle('called', i === idx));
            }
            if (pos >= chantEnd) {
              finish(game, choreo, input);
              return;
            }
          }
          loopId = requestAnimationFrame(frame);
        };
        loopId = requestAnimationFrame(frame);
      });

      idle();
    }

    /** Jasot publika: šum cez pásmový filter, ktorý sa nadýchne a doznie. */
    function crowdCheer(seconds, volume) {
      const c = beatEngine.ensureContext();
      const len = Math.floor(c.sampleRate * Math.max(0.5, seconds));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 0.6;
      const g = c.createGain();
      const t = c.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.6, seconds / 3));
      g.gain.setValueAtTime(volume, t + seconds * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(bp);
      bp.connect(g);
      g.connect(c.destination);
      src.start(t);
      src.stop(t + seconds + 0.05);
    }

    // =====================================================
    // VÝSLEDKY
    // =====================================================

    function finish(game, choreo, input) {
      stopLoop();
      const ratio = game.maxScore ? game.score / game.maxScore : 0;
      const stars = ratio >= 0.8 ? 3 : ratio >= 0.5 ? 2 : 1;
      const fans = 20 + Math.round(game.score / 50);
      const s = showSettings();
      const showNo = s.count + 1;
      const record = game.score > s.best;
      addFans(fans);
      update((x) => {
        x.show.count = showNo;
        if (record) x.show.best = game.score;
      });
      const awards = claimAwards({ ratio, notes: game.notes.length, maxCombo: game.maxCombo });
      const newCards = drawPhotocards(stars >= 3 ? 2 : 1, { outfitOverride: outfitOverride(), stars, showNo });
      const cheer = stars === 3 ? 'Legendárne vystúpenie! 🌟' : stars === 2 ? 'Publikum šalie! 💜' : 'Prvé pódium zvládnuté! 💪';

      body.innerHTML = `
        <section class="card results-card show-results">
          <div class="stars">${'⭐'.repeat(stars)}${'<span class="star-off">⭐</span>'.repeat(3 - stars)}</div>
          <h2>${cheer}</h2>
          <p class="muted" style="margin:0">Comeback Show #${showNo} · 🎬 ${esc(choreo.name)}</p>
          ${record && s.best ? '<p class="new-best">🏅 Nový rekord!</p>' : ''}
          <div class="result-score">${formatNumber(game.score)}</div>
          <div class="result-grid">
            <span class="grade-perfect">Perfect <b>${game.counts.perfect}</b></span>
            <span class="grade-great">Great <b>${game.counts.great}</b></span>
            <span class="grade-good">Good <b>${game.counts.good}</b></span>
            <span class="grade-miss">Skoro <b>${game.counts.miss}</b></span>
          </div>
          <p class="fans-won">+${formatNumber(fans)} fanúšikov 💜</p>
          ${awards.length ? `
            <div class="new-awards">
              ${awards.map((a) => `
                <div class="award-won">
                  <div class="trophy">${a.emoji}</div>
                  <div><b>${esc(a.name)}</b><br><small>+${a.fans} fanúšikov</small></div>
                </div>`).join('')}
            </div>` : ''}
          ${newCards.length ? `
            <h3 class="section-title" style="margin:6px 0 0">🃏 Nové photocards</h3>
            <div class="new-cards">${newCards.map((c, i) => photocardHTML(c, { className: 'deal', style: `--deal:${i}` })).join('')}</div>
            <p class="hint">Ťukni na kartu a otoč ju 🔄</p>` : ''}
          <div class="row center">
            <button class="btn" type="button" id="again">🔁 Ešte raz</button>
            <button class="btn btn-teal" type="button" id="to-cards">🃏 Zbierka</button>
            <button class="btn btn-ghost" type="button" id="to-menu">← Menu</button>
          </div>
        </section>`;
      toast(`+${fans} fanúšikov 💜`);
      if (awards.length) setTimeout(() => toast(`🏆 Nové ocenenie: ${awards.map((a) => a.name).join(', ')}!`, { duration: 4000 }), 600);

      body.querySelectorAll('.photocard').forEach((c) => c.addEventListener('click', () => c.classList.toggle('flipped')));
      $('#again').addEventListener('click', () => {
        if (input === 'camera' && camReady(cam)) showStage('camera');
        else if (input === 'camera') { view.tab = 'stage'; render(); } else showStage('tap');
      });
      $('#to-cards').addEventListener('click', () => { view.tab = 'cards'; releaseCam(cam); render(); });
      $('#to-menu').addEventListener('click', () => { view.tab = 'stage'; releaseCam(cam); render(); });
    }

    // =====================================================
    // ZBIERKA PHOTOCARDS
    // =====================================================

    function renderCards() {
      const all = getState().photocards;
      if (!all.length) {
        body.innerHTML = `
          <section class="card soon">
            <div class="big-emoji" aria-hidden="true">🃏</div>
            <h2>Zatiaľ žiadne photocards</h2>
            <p class="muted">Za každé vystúpenie na Comeback Show dostaneš photocard člena skupiny. Za ⭐⭐⭐ dokonca dve!</p>
            <button class="btn" type="button" id="go-show">🎤 Na pódium</button>
          </section>`;
        $('#go-show').addEventListener('click', () => { view.tab = 'stage'; render(); });
        return;
      }
      const names = [];
      for (const c of all) if (!names.includes(c.name)) names.push(c.name);
      const filter = view.cardFilter;
      const shown = all.filter((c) => filter === 'all' || c.name === filter).slice().reverse();
      const counts = { normal: 0, shiny: 0, special: 0 };
      all.forEach((c) => { counts[c.rarity] = (counts[c.rarity] || 0) + 1; });

      body.innerHTML = `
        <section class="card stack">
          <div class="cards-head">
            <h2 class="section-title" style="margin:0">🃏 Zbierka: ${all.length} ${all.length === 1 ? 'karta' : all.length < 5 ? 'karty' : 'kariet'}</h2>
            <span class="muted">${RARITIES.shiny.emoji} ${counts.shiny || 0} · ${RARITIES.special.emoji} ${counts.special || 0}</span>
          </div>
          <div class="chips" id="card-filter">
            <button class="chip" type="button" data-filter="all" aria-pressed="${filter === 'all'}">Všetci</button>
            ${names.map((n) => `<button class="chip" type="button" data-filter="${esc(n)}" aria-pressed="${n === filter}">${esc(n)}</button>`).join('')}
          </div>
          <div class="card-grid">${shown.map((c) => photocardHTML(c, { className: 'small', back: false })).join('')}</div>
        </section>`;

      $('#card-filter').addEventListener('click', (e) => {
        const b = e.target.closest('[data-filter]');
        if (!b) return;
        view.cardFilter = b.dataset.filter;
        renderCards();
      });
      body.querySelector('.card-grid').addEventListener('click', (e) => {
        const c = e.target.closest('[data-card]');
        if (c) openCard(c.dataset.card);
      });
    }

    /** Veľká karta cez celú obrazovku – ťuknutím sa otočí. */
    function openCard(id) {
      const card = getState().photocards.find((c) => c.id === id);
      if (!card) return;
      const overlay = document.createElement('div');
      overlay.className = 'card-overlay';
      overlay.innerHTML = `
        ${photocardHTML(card, { className: 'big' })}
        <p class="hint">Ťukni na kartu a otoč ju 🔄</p>
        <button class="btn btn-ghost" type="button">✖ Zavrieť</button>`;
      document.body.appendChild(overlay);
      const pc = overlay.querySelector('.photocard');
      pc.addEventListener('click', (e) => { e.stopPropagation(); pc.classList.toggle('flipped'); });
      const close = () => overlay.remove();
      overlay.querySelector('button').addEventListener('click', close);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
      openCard.close = close;
    }

    // =====================================================
    // OCENENIA
    // =====================================================

    function renderAwards() {
      // niektoré ocenenia (spev, fanúšikovia) sa dajú získať aj mimo pódia
      const fresh = claimAwards(null);
      if (fresh.length) toast(`🏆 Nové ocenenie: ${fresh.map((a) => a.name).join(', ')}!`, { duration: 4000 });
      const won = {};
      getState().awards.forEach((a) => { won[a.id] = a; });
      body.innerHTML = `
        <section class="card stack">
          <h2 class="section-title" style="margin:0">🏆 Ocenenia: ${Object.keys(won).length} z ${AWARDS.length}</h2>
          <div class="award-grid">
            ${AWARDS.map((a) => {
              const w = won[a.id];
              return `<div class="award ${w ? 'won' : 'locked'}">
                <div class="trophy">${w ? a.emoji : '🔒'}</div>
                <div class="award-name">${esc(a.name)}</div>
                <div class="award-how">${w ? `Získané ${esc(prettyDay(w.date))} 💜` : esc(a.how)}</div>
              </div>`;
            }).join('')}
          </div>
        </section>`;
    }

    render();

    return () => {
      closed = true;
      stopLoop();
      releaseCam(cam);
      if (openCard.close) openCard.close();
    };
  },
};

function prettyDay(key) {
  const [y, m, d] = String(key || '').split('-');
  return y ? `${Number(d)}. ${Number(m)}. ${y}` : '';
}
