// =========================================================
// beatlab.js – Beat Lab: k-popové beaty, nastavenie BPM, tap tempo
// =========================================================

import { getState, update } from '../store.js';
import { toast } from '../ui/ui.js';
import { beatEngine, BEAT_STYLES, TRACKS, TapTempo, MIN_BPM, MAX_BPM } from '../audio/beats.js';

const MIN_TAPS = 4; // od koľkých ťuknutí berieme tempo vážne

export default {
  title: 'Beat Lab 🎧',
  mount(el) {
    // načítanie uložených nastavení do enginu
    const settings = getState().settings;
    beatEngine.setBpm(settings.bpm);
    beatEngine.setStyle(settings.beatStyle);
    beatEngine.setVolume(settings.volume);
    beatEngine.setRate(1);
    for (const t of TRACKS) beatEngine.setTrackMuted(t.id, settings.mutedTracks.includes(t.id));

    const tapTempo = new TapTempo();
    let lastTap = null;

    el.innerHTML = `
      <div class="beat-layout">
        <section class="card beat-visual">
          <div class="beat-orb" id="orb">
            <div class="bpm-big"><span id="bpm-value"></span><small>BPM</small></div>
          </div>
          <div class="beat-dots" aria-hidden="true">
            ${[0, 1, 2, 3].map((i) => `<span class="beat-dot ${i === 0 ? 'first' : ''}" data-dot="${i}"></span>`).join('')}
          </div>
          <button class="btn" type="button" id="btn-play" style="min-width: 200px; font-size: 1.3rem;"></button>

          <div class="bpm-controls">
            <button class="btn btn-ghost btn-small" type="button" id="bpm-minus" aria-label="Pomalšie">−</button>
            <input type="range" id="bpm-slider" min="${MIN_BPM}" max="${MAX_BPM}" step="1" aria-label="Tempo v BPM">
            <button class="btn btn-ghost btn-small" type="button" id="bpm-plus" aria-label="Rýchlejšie">+</button>
          </div>
          <label class="row" style="width: 100%;">
            <span aria-hidden="true">🔈</span>
            <input type="range" id="volume" min="0" max="1" step="0.05" aria-label="Hlasitosť" style="flex: 1;">
            <span aria-hidden="true">🔊</span>
          </label>
        </section>

        <div class="stack">
          <section class="card">
            <h2 class="section-title">Štýl beatu</h2>
            <div class="chips" id="styles">
              ${Object.entries(BEAT_STYLES).map(([id, s]) => `
                <button class="chip" type="button" data-style="${id}">${s.emoji} ${s.label}</button>`).join('')}
            </div>
            <h2 class="section-title" style="margin-top: 18px;">Nástroje</h2>
            <div class="chips" id="tracks">
              ${TRACKS.map((t) => `
                <button class="chip" type="button" data-track="${t.id}">${t.emoji} ${t.label}</button>`).join('')}
            </div>
          </section>

          <section class="card stack">
            <h2 class="section-title" style="margin: 0;">👆 Tap tempo</h2>
            <p class="hint">Pusti si pieseň (napr. v Spotify) a ťukaj sem do rytmu – na každú dobu, ako keď tlieskaš.
              Appka zistí tempo a bude blikať aj hrať spolu s pesničkou.</p>
            <button class="tap-pad" type="button" id="tap-pad">
              <span id="tap-main">Ťukaj sem 👆</span>
              <small id="tap-info">aspoň ${MIN_TAPS}× do rytmu</small>
            </button>
            <div class="row center">
              <button class="btn btn-ghost btn-small" type="button" id="tap-half">÷2 pomalšie</button>
              <button class="btn btn-ghost btn-small" type="button" id="tap-double">×2 rýchlejšie</button>
              <button class="btn btn-teal btn-small" type="button" id="tap-sync" disabled>▶ Spustiť v rytme</button>
            </div>
            <p class="hint">💡 Tip: štýl <b>💡 Len svetlo</b> nehrá žiadny zvuk – iba bliká do rytmu tvojej piesne.</p>
          </section>
        </div>
      </div>`;

    const $ = (sel) => el.querySelector(sel);
    const orb = $('#orb');
    const dots = [...el.querySelectorAll('[data-dot]')];
    const slider = $('#bpm-slider');

    // ----- Vykreslenie stavu -----

    function refresh() {
      const snap = beatEngine.snapshot();
      $('#bpm-value').textContent = Math.round(snap.bpm);
      slider.value = Math.round(snap.bpm);
      $('#btn-play').textContent = snap.playing ? '⏹ Stop' : '▶ Hrať';
      for (const b of el.querySelectorAll('[data-style]')) {
        b.setAttribute('aria-pressed', String(b.dataset.style === snap.styleId));
      }
      const style = BEAT_STYLES[snap.styleId];
      const tracksUsable = !style.metronome && !style.silent;
      for (const b of el.querySelectorAll('[data-track]')) {
        b.setAttribute('aria-pressed', String(!snap.muted.includes(b.dataset.track)));
        b.disabled = !tracksUsable;
      }
      if (!snap.playing) dots.forEach((d) => d.classList.remove('on'));
    }

    function persist() {
      const snap = beatEngine.snapshot();
      update((s) => {
        s.settings.bpm = snap.bpm;
        s.settings.beatStyle = snap.styleId;
        s.settings.mutedTracks = snap.muted;
        s.settings.volume = beatEngine.volume;
      });
    }

    // ----- Animácia do rytmu -----

    const offBeat = beatEngine.on('beat', ({ beatInBar }) => {
      dots.forEach((d, i) => d.classList.toggle('on', i === beatInBar));
      orb.classList.remove('pulse', 'downbeat');
      void orb.offsetWidth; // reštart CSS animácie
      orb.classList.add('pulse');
      if (beatInBar === 0) orb.classList.add('downbeat');
    });
    const offState = beatEngine.on('state', refresh);

    // ----- Ovládanie -----

    $('#btn-play').addEventListener('click', () => beatEngine.toggle());

    const setBpm = (v) => { beatEngine.setBpm(v); persist(); };
    $('#bpm-minus').addEventListener('click', () => setBpm(Math.round(beatEngine.bpm) - 1));
    $('#bpm-plus').addEventListener('click', () => setBpm(Math.round(beatEngine.bpm) + 1));
    slider.addEventListener('input', () => setBpm(Number(slider.value)));

    const volume = $('#volume');
    volume.value = settings.volume;
    volume.addEventListener('input', () => { beatEngine.setVolume(Number(volume.value)); });
    volume.addEventListener('change', persist);

    $('#styles').addEventListener('click', (e) => {
      const b = e.target.closest('[data-style]');
      if (!b) return;
      beatEngine.setStyle(b.dataset.style);
      persist();
      if (!beatEngine.playing) beatEngine.start();
    });

    $('#tracks').addEventListener('click', (e) => {
      const b = e.target.closest('[data-track]');
      if (!b) return;
      const id = b.dataset.track;
      beatEngine.setTrackMuted(id, !beatEngine.muted.has(id));
      persist();
    });

    // ----- Tap tempo -----

    const pad = $('#tap-pad');
    function onTap() {
      beatEngine.ensureContext(); // odomknutie zvuku pri prvom dotyku (iPad)
      pad.classList.add('hit');
      setTimeout(() => pad.classList.remove('hit'), 80);

      const res = tapTempo.tap(performance.now());
      lastTap = res;
      if (res.count < MIN_TAPS || res.bpm === null) {
        $('#tap-main').textContent = res.count === 1 ? 'Ťuk! 👆' : `Ťuk ×${res.count}`;
        $('#tap-info').textContent = `ešte ${MIN_TAPS - res.count}× do rytmu`;
        return;
      }
      $('#tap-main').textContent = `${Math.round(res.bpm)} BPM`;
      $('#tap-info').textContent = `${res.count} ťuknutí · pokračuj pre presnejšie tempo`;
      $('#tap-sync').disabled = false;

      if (res.bpm < MIN_BPM || res.bpm > MAX_BPM) {
        $('#tap-info').textContent = `Tempo mimo ${MIN_BPM}–${MAX_BPM}, skús ÷2 alebo ×2`;
        return;
      }
      setBpm(res.bpm);
      // ak už beat hrá, posunieme ho tak, aby doby padli na ťuknutia
      if (beatEngine.playing) beatEngine.realign(beatEngine.perfToAudioTime(res.lastBeatMs));
    }
    // pointerdown reaguje hneď pri dotyku (click by mal oneskorenie)
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(); });
    pad.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); onTap(); }
    });

    const scaleTempo = (factor) => {
      const next = beatEngine.bpm * factor;
      if (next < MIN_BPM || next > MAX_BPM) {
        toast(`Tempo musí byť medzi ${MIN_BPM} a ${MAX_BPM} BPM 🙂`);
        return;
      }
      setBpm(next);
      $('#tap-main').textContent = `${Math.round(beatEngine.bpm)} BPM`;
    };
    $('#tap-half').addEventListener('click', () => scaleTempo(0.5));
    $('#tap-double').addEventListener('click', () => scaleTempo(2));

    $('#tap-sync').addEventListener('click', () => {
      if (!lastTap || lastTap.bpm === null) return;
      beatEngine.start({ alignTo: beatEngine.perfToAudioTime(lastTap.lastBeatMs) });
      toast('Beat beží v rytme tvojich ťuknutí 💜');
    });

    refresh();

    return () => {
      offBeat();
      offState();
      beatEngine.stop();
    };
  },
};
