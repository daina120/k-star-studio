// =========================================================
// vocal.js – Vocal Studio: spievaj melódie a nahrávaj sa s efektmi
//
// Karta 🎵 Spievanie: melódia beží ako čiary, hlas je svietiaca bodka.
// Karta 🎙️ Nahrávanie: nahrávka max. 30 s, efekty, prehratie, uloženie.
//
// Mikrofón sa zapne až keď treba a vypne sa pri odchode z obrazovky.
// Na testovanie bez mikrofónu: adresa s ?fakemic (generovaný "spev").
// =========================================================

import { getState, update, addFans } from '../store.js';
import { esc, toast, formatNumber } from '../ui/ui.js';
import { beatEngine } from '../audio/beats.js';
import { MicInput, micSupport, micErrorMessage, noteName, foldToOctave } from '../audio/pitch.js';
import {
  MELODIES, MELODY_BY_ID, TRANSPOSE, COUNT_IN_BEATS, SingSession, timedNotes, melodyLength, noteGrade,
} from '../vocal/melodies.js';
import {
  EFFECTS, playWithEffect, renderWithEffect, encodeWav, downloadBlob, playNote,
} from '../vocal/effects.js';

const MAX_RECORD_SECONDS = 30;
const TABS = [
  { id: 'sing', label: '🎵 Spievanie' },
  { id: 'record', label: '🎙️ Nahrávanie' },
];

function vocalSettings() {
  return Object.assign({ privacyOk: false, transpose: 0, guide: false, best: {}, melodyId: 'stars' }, getState().vocal);
}

export default {
  title: 'Vocal Studio 🎤',
  mount(el) {
    const view = { tab: 'sing' };
    let mic = null;
    let micPromise = null;
    let loopId = null;
    let sounds = [];        // naplánované tóny melódie (na zastavenie)
    let playback = null;    // prehrávaná nahrávka
    let recording = null;   // AudioBuffer poslednej nahrávky
    let effectId = 'none';
    let closed = false;

    const ctx = () => beatEngine.ensureContext();

    el.innerHTML = `
      <div class="tabs" role="tablist" id="vocal-tabs">
        ${TABS.map((t) => `<button class="chip" type="button" role="tab" data-tab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div id="vocal-body"></div>`;
    const body = el.querySelector('#vocal-body');
    const tabs = el.querySelector('#vocal-tabs');
    const $ = (sel) => el.querySelector(sel);

    tabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b || b.dataset.tab === view.tab) return;
      view.tab = b.dataset.tab;
      render();
    });

    function stopAll() {
      if (loopId) cancelAnimationFrame(loopId);
      loopId = null;
      sounds.forEach((s) => s.stop());
      sounds = [];
      if (playback) playback.stop();
      playback = null;
      if (mic) {
        if (mic.recording) mic.stopRecording();
        mic.setFakeMidi(null);
      }
    }

    function render() {
      stopAll();
      for (const b of tabs.querySelectorAll('[data-tab]')) {
        b.setAttribute('aria-pressed', String(b.dataset.tab === view.tab));
        b.setAttribute('aria-selected', String(b.dataset.tab === view.tab));
      }
      if (view.tab === 'sing') renderSing(); else renderRecord();
    }

    // =====================================================
    // MIKROFÓN (+ vysvetlenie súkromia pred prvým zapnutím)
    // =====================================================

    function withMic(next) {
      if (mic) { next(); return; }
      const support = micSupport();
      if (!support.ok) { toast(support.reason, { duration: 5000 }); return; }
      if (vocalSettings().privacyOk) { openMic(next); return; }
      stopAll();
      body.innerHTML = `
        <section class="card privacy-card">
          <div class="big-emoji" aria-hidden="true">🎤🔒</div>
          <h2>Mikrofón je len pre teba</h2>
          <ul class="privacy-list">
            <li>👂 Mikrofón ťa počuje <b>len tu v appke</b>, aby spoznal, aký tón spievaš.</li>
            <li>🏠 Zvuk sa <b>nikam neposiela</b>. Nahrávka ostane len v tomto zariadení.</li>
            <li>💾 Súbor sa uloží, iba keď sama ťukneš na <b>Uložiť</b>.</li>
            <li>📴 Keď odídeš z Vocal Studia, mikrofón sa sám vypne.</li>
          </ul>
          <p class="muted">Prehliadač sa ťa teraz opýta, či môže zapnúť mikrofón. Ťukni na <b>Povoliť</b>.</p>
          <div class="row center">
            <button class="btn" type="button" id="mic-ok">Rozumiem, zapnúť mikrofón 🎤</button>
            <button class="btn btn-ghost" type="button" id="mic-no">← Späť</button>
          </div>
        </section>`;
      $('#mic-ok').addEventListener('click', () => {
        update((s) => { s.vocal.privacyOk = true; });
        openMic(next);
      });
      $('#mic-no').addEventListener('click', render);
    }

    async function openMic(next) {
      if (!micPromise) {
        const m = new MicInput(ctx());
        micPromise = m.start().then(() => m);
      }
      try {
        const m = await micPromise;
        if (closed) { m.stop(); return; }
        mic = m;
        render();
        next();
      } catch (err) {
        console.error(err);
        micPromise = null;
        if (closed) return;
        render();
        toast(micErrorMessage(err), { duration: 6000 });
      }
    }

    // =====================================================
    // SPIEVANIE
    // =====================================================

    function renderSing() {
      const s = vocalSettings();
      const melody = MELODY_BY_ID[s.melodyId] || MELODIES[0];
      body.innerHTML = `
        <div class="vocal-layout">
          <section class="card stack">
            <div class="chips" id="melodies">
              ${MELODIES.map((m) => {
                const best = s.best[m.id];
                return `<button class="chip" type="button" data-melody="${m.id}" aria-pressed="${m.id === melody.id}">
                  ${m.emoji} ${esc(m.name)}${best ? ` <small class="best-pct">${best} %</small>` : ''}</button>`;
              }).join('')}
            </div>
            <div class="sing-stage" id="sing-stage">
              <canvas id="sing-canvas"></canvas>
              <div class="countdown" id="v-countdown"></div>
              <div class="judge" id="v-judge"></div>
              <div class="pitch-pill" id="pitch-pill"></div>
            </div>
            <div class="row center">
              <button class="btn btn-teal" type="button" id="listen">▶ Vypočuť</button>
              <button class="btn" type="button" id="sing">🎤 Spievať</button>
              <button class="btn btn-ghost" type="button" id="stop" hidden>⏹ Stop</button>
            </div>
            <div id="sing-result"></div>
          </section>

          <section class="card stack vocal-options">
            <div class="field">
              <span class="field-label">Výška melódie</span>
              <div class="chips" id="transpose">
                ${TRANSPOSE.map((t) => `<button class="chip" type="button" data-tr="${t.id}" aria-pressed="${t.id === s.transpose}">${t.label}</button>`).join('')}
              </div>
            </div>
            <button class="chip" type="button" id="guide" aria-pressed="${s.guide}">🎹 Hrať melódiu aj počas spevu</button>
            <p class="hint">💡 Najprv si melódiu <b>vypočuj</b>, potom ju zaspievaj. Svietiaca bodka je tvoj hlas –
              snaž sa, aby bola na čiare. Môžeš spievať aj vyššie či nižšie o celú oktávu, aj to sa ráta.</p>
            <p class="hint">🎧 Melódiu počas spevu zapni len so slúchadlami, inak ju mikrofón počuje namiesto teba.</p>
          </section>
        </div>`;

      const canvas = $('#sing-canvas');
      const judgeEl = $('#v-judge');
      const countdownEl = $('#v-countdown');
      const pill = $('#pitch-pill');
      const notes = () => timedNotes(melody, vocalSettings().transpose);
      let trail = [];
      let lastJudged = -1;
      let frameNo = 0;

      $('#melodies').addEventListener('click', (e) => {
        const b = e.target.closest('[data-melody]');
        if (!b) return;
        update((st) => { st.vocal.melodyId = b.dataset.melody; });
        renderSing();
      });
      $('#transpose').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tr]');
        if (!b) return;
        update((st) => { st.vocal.transpose = Number(b.dataset.tr); });
        renderSing();
      });
      $('#guide').addEventListener('click', (e) => {
        const on = !vocalSettings().guide;
        update((st) => { st.vocal.guide = on; });
        e.currentTarget.setAttribute('aria-pressed', String(on));
      });

      function setRunning(running) {
        $('#listen').hidden = running;
        $('#sing').hidden = running;
        $('#stop').hidden = !running;
      }

      /** Naplánuje tóny melódie od času t0 (sekundy AudioContextu). */
      function scheduleMelody(t0, volume) {
        const beat = 60 / melody.bpm;
        for (const n of notes()) sounds.push(playNote(ctx(), n.midi, t0 + n.start * beat, n.beats * beat * 0.92, volume));
      }

      function showPitch(p) {
        if (!p) { pill.textContent = mic ? '🎤 …' : ''; return; }
        pill.textContent = `🎤 ${noteName(p.midi)}`;
      }

      // ----- pokoj: melódia stojí, bodka ukazuje hlas -----
      function idle() {
        frameNo++;
        let voice = null;
        if (mic && frameNo % 2 === 0) {
          const p = mic.readPitch();
          showPitch(p);
          if (p) {
            const center = notes().reduce((a, n) => a + n.midi, 0) / notes().length;
            voice = foldToOctave(p.midi, center);
          }
          idle.voice = voice;
        }
        drawStage(canvas, { notes: notes(), pos: -0.5, voice: idle.voice, trail: [], grades: [] });
        loopId = requestAnimationFrame(idle);
      }

      function run(mode) {
        stopAll();
        setRunning(true);
        $('#sing-result').innerHTML = '';
        judgeEl.className = 'judge';
        trail = [];
        lastJudged = -1;
        const c = ctx();
        const beat = 60 / melody.bpm;
        const lead = mode === 'sing' ? COUNT_IN_BEATS : 0;
        const t0 = c.currentTime + 0.25;
        // odpočítanie: ťuknutia len pred melódiou (aby ich mikrofón nerátal ako spev)
        if (mode === 'sing') {
          for (let i = 0; i < COUNT_IN_BEATS; i++) sounds.push(playNote(c, i === 0 ? 96 : 91, t0 + i * beat, 0.07, 0.12));
        }
        if (mode === 'listen' || vocalSettings().guide) scheduleMelody(t0 + lead * beat, mode === 'listen' ? 0.28 : 0.12);

        const session = new SingSession(melody, vocalSettings().transpose);
        const allNotes = notes();
        const length = melodyLength(melody);
        let lastCount = null;
        let lastPitch = null;

        const frame = () => {
          frameNo++;
          const pos = (c.currentTime - t0) / beat - lead;
          let voice = null;
          let hit = false;

          if (mode === 'sing') {
            const left = Math.ceil(-pos);
            if (pos < 0 && left !== lastCount && left <= COUNT_IN_BEATS) {
              lastCount = left;
              countdownEl.textContent = left === 1 ? 'Spievaj! 🎤' : String(left - 1);
              countdownEl.className = 'countdown show';
              void countdownEl.offsetWidth;
              countdownEl.classList.add('pop');
            } else if (pos >= 0.6) {
              countdownEl.className = 'countdown';
            }

            if (mic.isFake) {
              const n = session.noteAt(pos);
              mic.setFakeMidi(n ? n.midi + (Math.random() - 0.5) * 0.3 : null);
            }
            // výška tónu len v každom 2. snímku – staršie tablety by inak nestíhali
            if (frameNo % 2 === 0) lastPitch = mic.readPitch();
            const p = lastPitch;
            showPitch(p);
            const cur = session.noteAt(pos);
            const target = cur ? cur.midi : allNotes[0].midi;
            if (p) voice = foldToOctave(p.midi, target);
            const r = session.add(pos, voice);
            if (r && r.hit) hit = true;
            if (voice !== null && pos >= -0.5) trail.push({ pos, midi: voice, hit });
            if (trail.length > 400) trail.shift();

            // hodnotenie noty hneď, ako skončí
            session.notes.forEach((n, i) => {
              if (i > lastJudged && pos >= n.start + n.beats) {
                lastJudged = i;
                const sc = n.frames ? n.sum / n.frames : 0;
                const g = noteGrade(sc);
                n.grade = g.id;
                judgeEl.textContent = g.label;
                judgeEl.className = `judge show grade-${g.id}`;
                void judgeEl.offsetWidth;
                judgeEl.classList.add('pop');
              }
            });
          }

          drawStage(canvas, {
            notes: allNotes,
            pos,
            voice,
            hit,
            trail,
            grades: session.notes.map((n) => n.grade || null),
          });

          if (pos > length + 0.4) {
            stopAll();
            setRunning(false);
            if (mode === 'sing') showResult(session);
            idle();
            return;
          }
          loopId = requestAnimationFrame(frame);
        };
        loopId = requestAnimationFrame(frame);
      }

      function showResult(session) {
        const res = session.result();
        const pct = Math.round(res.accuracy * 100);
        const stars = pct >= 70 ? 3 : pct >= 45 ? 2 : 1;
        const fans = 5 + Math.round(res.accuracy * 30);
        const prev = vocalSettings().best[melody.id] || 0;
        const record = pct > prev;
        addFans(fans);
        update((st) => {
          if (!st.vocal.best) st.vocal.best = {};
          if (record) st.vocal.best[melody.id] = pct;
        });
        const cheer = stars === 3 ? 'Main vocal! 🌟' : stars === 2 ? 'Krásne si spievala! 💜' : 'Dobrý začiatok! Skús ešte raz 💪';
        $('#sing-result').innerHTML = `
          <div class="sing-result">
            <div class="stars">${'⭐'.repeat(stars)}${'<span class="star-off">⭐</span>'.repeat(3 - stars)}</div>
            <h3>${cheer}</h3>
            <div class="result-score">${pct} %</div>
            <div class="note-grades" aria-label="Hodnotenie jednotlivých tónov">
              ${res.grades.map((g, i) => `<span class="grade-${g}" title="${noteName(session.notes[i].midi)}">${noteGrade(res.scores[i]).emoji}<small>${noteName(session.notes[i].midi)}</small></span>`).join('')}
            </div>
            ${record && prev ? '<p class="new-best">🏅 Nový rekord!</p>' : ''}
            <p class="fans-won">+${formatNumber(fans)} fanúšikov 💜</p>
          </div>`;
        toast(`+${fans} fanúšikov 💜`);
        const box = $('#sing-result');
        if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        // obnoví percentá v čipoch melódií
        const chip = el.querySelector(`[data-melody="${melody.id}"]`);
        if (chip && record) {
          chip.innerHTML = `${melody.emoji} ${esc(melody.name)} <small class="best-pct">${pct} %</small>`;
        }
      }

      $('#listen').addEventListener('click', () => run('listen'));
      $('#sing').addEventListener('click', () => {
        if (mic) { run('sing'); return; }
        // po zapnutí mikrofónu sa obrazovka prekreslí – ťukneme na nové tlačidlo
        withMic(() => { const b = $('#sing'); if (b) b.click(); });
      });
      $('#stop').addEventListener('click', () => {
        stopAll();
        setRunning(false);
        countdownEl.className = 'countdown';
        idle();
      });

      idle();
    }

    // =====================================================
    // NAHRÁVANIE
    // =====================================================

    function renderRecord() {
      body.innerHTML = `
        <div class="vocal-layout">
          <section class="card stack record-card">
            <button class="rec-btn" type="button" id="rec" aria-label="Nahrávať">
              <span class="rec-dot"></span>
            </button>
            <div class="rec-time" id="rec-time">Ťukni a nahraj sa (max ${MAX_RECORD_SECONDS} s)</div>
            <div class="level" aria-hidden="true"><div class="level-fill" id="level"></div></div>
            <canvas class="wave" id="wave"></canvas>
          </section>

          <section class="card stack">
            <h2 class="section-title" style="margin:0">✨ Efekt</h2>
            <div class="chips" id="effects">
              ${EFFECTS.map((f) => `<button class="chip" type="button" data-fx="${f.id}" aria-pressed="${f.id === effectId}">${f.emoji} ${f.label}</button>`).join('')}
            </div>
            <div class="row center">
              <button class="btn btn-teal" type="button" id="play" disabled>▶ Prehrať</button>
              <button class="btn" type="button" id="save" disabled>💾 Uložiť</button>
              <button class="btn btn-ghost btn-small" type="button" id="discard" disabled>🗑️ Zahodiť</button>
            </div>
            <p class="hint">🔒 Nahrávka je len v tomto zariadení. Keď odídeš z Vocal Studia, zmizne –
              ak si ju chceš nechať, ťukni na <b>Uložiť</b> (uloží sa ako súbor do Stiahnutých).</p>
          </section>
        </div>`;

      const recBtn = $('#rec');
      const wave = $('#wave');
      const levelEl = $('#level');
      const timeEl = $('#rec-time');

      function refreshButtons() {
        const has = !!recording;
        $('#play').disabled = !has;
        $('#save').disabled = !has;
        $('#discard').disabled = !has;
        $('#play').textContent = playback ? '⏹ Stop' : '▶ Prehrať';
      }

      function drawWave() {
        drawWaveform(wave, recording, playback && playback.progress ? playback.progress() : -1);
      }

      // živá hlasitosť, kým je mikrofón zapnutý
      function idle() {
        if (mic && !mic.recording) {
          mic.readPitch();
          levelEl.style.width = `${Math.round(mic.level() * 100)}%`;
        }
        drawWave();
        loopId = requestAnimationFrame(idle);
      }

      function startRec() {
        stopAll();
        recording = null;
        mic.startRecording();
        recBtn.classList.add('on');
        recBtn.setAttribute('aria-label', 'Zastaviť nahrávanie');
        refreshButtons();
        if (mic.isFake) mic.setFakeMidi(64);
        let fakeStep = 0;
        const frame = () => {
          const sec = mic.recordedSeconds();
          if (mic.isFake && ++fakeStep % 20 === 0) mic.setFakeMidi(60 + ((fakeStep / 20) % 8));
          const p = mic.readPitch();
          levelEl.style.width = `${Math.round(mic.level() * 100)}%`;
          timeEl.textContent = `⏺ ${formatTime(sec)} / ${formatTime(MAX_RECORD_SECONDS)}${p ? `  ·  🎵 ${noteName(p.midi)}` : ''}`;
          if (sec >= MAX_RECORD_SECONDS) { stopRec(); return; }
          loopId = requestAnimationFrame(frame);
        };
        loopId = requestAnimationFrame(frame);
      }

      function stopRec() {
        if (loopId) cancelAnimationFrame(loopId);
        loopId = null;
        recording = mic.stopRecording();
        mic.setFakeMidi(null);
        recBtn.classList.remove('on');
        recBtn.setAttribute('aria-label', 'Nahrávať');
        timeEl.textContent = recording ? `✅ Nahrávka ${formatTime(recording.duration)} – vyber efekt a prehraj si ju!` : 'Nič sa nenahralo, skús znova';
        refreshButtons();
        idle();
      }

      recBtn.addEventListener('click', () => {
        if (mic) {
          if (mic.recording) stopRec(); else startRec();
          return;
        }
        // po zapnutí mikrofónu sa obrazovka prekreslí – ťukneme na nové tlačidlo
        withMic(() => { const b = $('#rec'); if (b) b.click(); });
      });

      $('#effects').addEventListener('click', (e) => {
        const b = e.target.closest('[data-fx]');
        if (!b) return;
        effectId = b.dataset.fx;
        for (const x of el.querySelectorAll('[data-fx]')) x.setAttribute('aria-pressed', String(x === b));
        if (recording) play(); // hneď počuť, ako znie
      });

      function play() {
        if (playback) { playback.stop(); playback = null; }
        const c = ctx();
        playback = playWithEffect(c, recording, effectId);
        const startAt = c.currentTime;
        const handle = playback;
        playback.progress = () => Math.min(1, (c.currentTime - startAt) / handle.duration);
        playback.onended = () => {
          if (playback === handle) playback = null;
          refreshButtons();
        };
        refreshButtons();
      }

      $('#play').addEventListener('click', () => {
        if (!recording) return;
        if (playback) { playback.stop(); playback = null; refreshButtons(); } else play();
      });

      $('#save').addEventListener('click', async () => {
        if (!recording) return;
        const btn = $('#save');
        btn.disabled = true;
        btn.textContent = '⏳ Ukladám…';
        try {
          const rendered = await renderWithEffect(recording, effectId);
          const blob = encodeWav(rendered);
          const d = new Date();
          const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
          downloadBlob(blob, `k-star-nahravka-${stamp}-${effectId}.wav`);
          toast('Nahrávka je uložená v Stiahnutých 💾');
        } catch (err) {
          console.error(err);
          toast('Uloženie sa nepodarilo 😢');
        }
        if ($('#save')) { $('#save').textContent = '💾 Uložiť'; refreshButtons(); }
      });

      $('#discard').addEventListener('click', () => {
        stopAll();
        recording = null;
        timeEl.textContent = `Ťukni a nahraj sa (max ${MAX_RECORD_SECONDS} s)`;
        refreshButtons();
        idle();
      });

      refreshButtons();
      idle();
    }

    render();

    return () => {
      closed = true;
      stopAll();
      if (mic) mic.stop();
      mic = null;
      if (micPromise) micPromise.then((m) => m.stop()).catch(() => {});
      micPromise = null;
    };
  },
};

// ---------- Kreslenie ----------

function formatTime(sec) {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Nastaví rozlíšenie canvasu podľa jeho veľkosti na obrazovke. Vracia 2D kontext. */
function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

function roundRect(g, x, y, w, h, r) {
  const rr = Math.min(r, h / 2, w / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

const GRADE_COLORS = { perfect: '#ffe066', great: '#3ff3e0', good: '#ffb3e3', miss: '#8a7aa8' };

/**
 * Pódium spevu: noty ako čiary prichádzajúce sprava, hlas ako bodka
 * na zvislej čiare "teraz".
 */
function drawStage(canvas, { notes, pos, voice, hit, trail, grades }) {
  const g = fitCanvas(canvas);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  g.clearRect(0, 0, W, H);

  const lo = Math.min(...notes.map((n) => n.midi)) - 3;
  const hi = Math.max(...notes.map((n) => n.midi)) + 3;
  const pad = 18;
  const y = (m) => pad + ((hi - m) / (hi - lo)) * (H - 2 * pad);
  const nowX = W * 0.22;
  const pxPerBeat = Math.max(70, W * 0.15);
  const x = (beat) => nowX + (beat - pos) * pxPerBeat;
  const rowH = (H - 2 * pad) / (hi - lo);

  // vodorovné linky (každý poltón jemne, tóny melódie výraznejšie)
  const used = new Set(notes.map((n) => n.midi));
  g.font = '700 12px system-ui, sans-serif';
  g.textBaseline = 'middle';
  for (let m = Math.ceil(lo); m <= hi; m++) {
    g.strokeStyle = used.has(m) ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, y(m));
    g.lineTo(W, y(m));
    g.stroke();
    if (used.has(m)) {
      g.fillStyle = 'rgba(203,189,232,0.8)';
      g.fillText(noteName(m), 6, y(m));
    }
  }

  // noty
  notes.forEach((n, i) => {
    const x1 = x(n.start) + 2;
    const x2 = x(n.start + n.beats) - 2;
    if (x2 < 0 || x1 > W) return;
    const active = pos >= n.start && pos < n.start + n.beats;
    const grade = grades[i];
    g.fillStyle = grade ? GRADE_COLORS[grade] : active ? '#ff6ec7' : 'rgba(166,107,255,0.75)';
    g.shadowColor = active ? '#ff6ec7' : 'transparent';
    g.shadowBlur = active ? 18 : 0;
    roundRect(g, x1, y(n.midi) - rowH * 0.38, x2 - x1, rowH * 0.76, 10);
    g.fill();
  });
  g.shadowBlur = 0;

  // čiara "teraz"
  g.strokeStyle = 'rgba(63,243,224,0.6)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(nowX, 0);
  g.lineTo(nowX, H);
  g.stroke();

  // stopa hlasu
  for (const t of trail) {
    const tx = x(t.pos);
    if (tx < 0) continue;
    g.fillStyle = t.hit ? 'rgba(63,243,224,0.8)' : 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.arc(tx, y(t.midi), 3, 0, Math.PI * 2);
    g.fill();
  }

  // bodka hlasu
  if (voice !== null && voice !== undefined) {
    const vy = Math.max(6, Math.min(H - 6, y(voice)));
    g.shadowColor = hit ? '#3ff3e0' : '#ffffff';
    g.shadowBlur = 22;
    g.fillStyle = hit ? '#3ff3e0' : '#ffffff';
    g.beginPath();
    g.arc(nowX, vy, 11, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  }
}

/** Priebeh nahrávky (vlnovka) + kde práve je prehrávanie. */
function drawWaveform(canvas, buffer, progress) {
  const g = fitCanvas(canvas);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  g.clearRect(0, 0, W, H);
  if (!buffer) {
    g.strokeStyle = 'rgba(255,255,255,0.15)';
    g.beginPath();
    g.moveTo(0, H / 2);
    g.lineTo(W, H / 2);
    g.stroke();
    return;
  }
  // vlnovku si pamätáme, nech sa neprepočítava v každom snímku
  if (canvas._buffer !== buffer || canvas._w !== W) {
    const d = buffer.getChannelData(0);
    const cols = [];
    const step = Math.max(1, Math.floor(d.length / W));
    let peak = 0.0001;
    for (let i = 0; i < W; i++) {
      let mn = 0;
      let mx = 0;
      for (let j = i * step; j < Math.min(d.length, (i + 1) * step); j++) {
        if (d[j] < mn) mn = d[j];
        if (d[j] > mx) mx = d[j];
      }
      cols.push([mn, mx]);
      peak = Math.max(peak, mx, -mn);
    }
    canvas._cols = cols;
    canvas._peak = peak;
    canvas._buffer = buffer;
    canvas._w = W;
  }
  const cols = canvas._cols;
  const scale = (H / 2 - 4) / canvas._peak;
  const playedX = progress >= 0 ? progress * W : -1;
  for (let i = 0; i < cols.length; i++) {
    g.fillStyle = i < playedX ? '#3ff3e0' : '#ff6ec7';
    const top = H / 2 - cols[i][1] * scale;
    const bottom = H / 2 - cols[i][0] * scale;
    g.fillRect(i, top, 1, Math.max(1, bottom - top));
  }
}
