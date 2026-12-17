// =========================================================
// beats.js – generátor k-popových beatov (Web Audio API) + tap tempo
//
// Všetky zvuky sa syntetizujú v kóde: žiadne audio súbory.
// Plánovanie je "lookahead" štýlom: časovač každých 25 ms naplánuje
// noty na najbližších ~120 ms presne na hodinách AudioContextu,
// takže rytmus je stabilný aj keď je hlavné vlákno zaneprázdnené.
//
// Mriežka: 16 krokov na takt (šestnástinové noty), 4 takty v slučke.
// =========================================================

export const MIN_BPM = 60;
export const MAX_BPM = 180;
export const STEPS_PER_BEAT = 4;
export const STEPS_PER_BAR = 16;

/** Stopy, ktoré sa dajú stlmiť. */
export const TRACKS = [
  { id: 'kick', label: 'Kick', emoji: '🥁' },
  { id: 'snare', label: 'Snare', emoji: '👏' },
  { id: 'hat', label: 'Hi-hat', emoji: '✨' },
  { id: 'bass', label: 'Basa', emoji: '🎸' },
  { id: 'synth', label: 'Synth', emoji: '🎹' },
];

// ---------- Hudobné pomôcky ----------

const NOTE_INDEX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/** MIDI číslo → frekvencia v Hz. */
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Akord zo zápisu, napr. 'Am', 'F', 'Bb', 'C#m'.
 * Vráti tóny akordu (okolo stredného C) a basový tón (2. oktáva).
 */
function parseChord(name) {
  const minor = name.endsWith('m');
  const rootName = minor ? name.slice(0, -1) : name;
  const pc = NOTE_INDEX[rootName];
  // koreň akordu v rozsahu MIDI 55–66, aby akordy zneli v rovnakej polohe
  let root = 48 + pc;
  if (root < 55) root += 12;
  const third = minor ? 3 : 4;
  let bass = 36 + pc;
  if (bass > 44) bass -= 12;
  return { notes: [root, root + third, root + 7], bass };
}

// ---------- Štýly beatov ----------
// Zápis vzorov po krokoch (16 znakov = 1 takt):
//   bicie:  x = úder, X = dôrazný úder, o = otvorený hi-hat, . = ticho
//   basa:   x = základný tón, o = o oktávu vyššie, 5 = kvinta, 3 = tercia
//   synth:  x = akord (stab), a = arpeggio (jeden tón akordu), p = plocha (pad) na celý takt

export const BEAT_STYLES = {
  pop: {
    label: 'Bubblegum Pop',
    emoji: '🍬',
    chords: ['C', 'G', 'Am', 'F'],
    kick:  'x...x...x...x...',
    snare: '....x.......x...',
    hat:   'x.o.x.o.x.o.x.ox',
    bass:  'x..x..o.x..x..5.',
    synth: 'x..x..x...x.x...',
    snareKind: 'clap',
    bassKind: 'saw',
    bassLen: 2,
    synthKind: 'pluck',
  },
  girlcrush: {
    label: 'Girl Crush',
    emoji: '🔥',
    chords: ['Dm', 'Bb', 'Gm', 'A'],
    kick:  'x......x..x.....',
    snare: '........X.......',
    hat:   'x.x.x.x.x.xxx.x.',
    bass:  'x......x..x.....',
    synth: 'a..a..a.a..a..a.',
    snareKind: 'snare',
    bassKind: '808',
    bassLen: 6,
    synthKind: 'pluck',
  },
  dreamy: {
    label: 'Dreamy',
    emoji: '🌙',
    chords: ['F', 'C', 'Dm', 'Bb'],
    kick:  'x.......x.x.....',
    snare: '....x.......x...',
    hat:   'x.x.x.x.x.x.x.x.',
    bass:  'x.......x.....5.',
    synth: 'p.......a.a.a.a.',
    snareKind: 'rim',
    bassKind: 'sub',
    bassLen: 7,
    synthKind: 'pad',
  },
  edm: {
    label: 'Festival Drop',
    emoji: '⚡',
    chords: ['Am', 'F', 'C', 'G'],
    kick:  'x...x...x...x...',
    snare: '....x.......x...',
    hat:   '..o...o...o...o.',
    bass:  '..x...x...x...x.',
    synth: 'aaaaaaaaaaaaaaaa',
    snareKind: 'clap',
    bassKind: 'saw',
    bassLen: 2,
    synthKind: 'super',
  },
  metronome: {
    label: 'Metronóm',
    emoji: '⏱️',
    metronome: true,
  },
  silent: {
    label: 'Len svetlo',
    emoji: '💡',
    silent: true, // žiadny zvuk – na tancovanie k hudbe pustenej inde
  },
};

// ---------- Engine ----------

class BeatEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.playing = false;
    this.bpm = 110;
    this.rate = 1;              // 0.75 = spomalené, 1 = normálne, 1.15 = rýchle
    this.styleId = 'pop';
    this.muted = new Set();
    this.volume = 0.8;

    this.stepIndex = 0;         // poradové číslo nasledujúceho kroku
    this.nextStepTime = 0;      // čas nasledujúceho kroku na hodinách AudioContextu
    this.timerId = null;
    this.rafId = null;
    this.visualQueue = [];      // naplánované kroky čakajúce na vizuálne upozornenie
    this.listeners = { step: new Set(), beat: new Set(), state: new Set() };
  }

  /** AudioContext sa smie vytvoriť až po dotyku (pravidlá prehliadačov, hlavne iPad). */
  ensureContext() {
    if (!this.ctx) {
      // Safari 17+: zvuk hrá aj pri zapnutom tichom režime (ako hudobná appka)
      if (navigator.audioSession) {
        try { navigator.audioSession.type = 'playback'; } catch { /* nepodporované */ }
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'interactive' });

      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);

      // 1 sekunda bieleho šumu – základ pre snare a hi-hat
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  get style() { return BEAT_STYLES[this.styleId] || BEAT_STYLES.pop; }
  get effectiveBpm() { return this.bpm * this.rate; }
  get beatDuration() { return 60 / this.effectiveBpm; }
  get stepDuration() { return this.beatDuration / STEPS_PER_BEAT; }

  // ----- Odbery udalostí -----

  /** Udalosti: 'step' (každá šestnástina), 'beat' (každá doba), 'state' (štart/stop/zmena). */
  on(event, fn) {
    this.listeners[event].add(fn);
    return () => this.listeners[event].delete(fn);
  }

  emit(event, payload) {
    for (const fn of this.listeners[event]) fn(payload);
  }

  // ----- Ovládanie -----

  /**
   * Spustí beat. `alignTo` (čas AudioContextu) = doba, na ktorú sa má beat
   * zarovnať, napr. posledné ťuknutie pri tap tempe.
   */
  start({ alignTo = null } = {}) {
    const ctx = this.ensureContext();
    if (this.playing) this.stop();
    this.playing = true;
    this.stepIndex = 0;
    this.nextStepTime = alignTo === null
      ? ctx.currentTime + 0.08
      : this.nextBeatFrom(alignTo, ctx.currentTime + 0.05);
    this.visualQueue = [];
    this.timerId = setInterval(() => this.schedule(), 25);
    this.schedule();
    this.rafId = requestAnimationFrame(() => this.visualTick());
    this.emit('state', this.snapshot());
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timerId);
    cancelAnimationFrame(this.rafId);
    this.visualQueue = [];
    this.emit('state', this.snapshot());
  }

  toggle() {
    if (this.playing) this.stop(); else this.start();
  }

  setBpm(bpm) {
    // na desatiny – pri tap tempe by zaokrúhlenie na celé číslo časom "ujelo" od piesne
    this.bpm = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm * 10) / 10));
    this.emit('state', this.snapshot());
  }

  setRate(rate) {
    this.rate = rate;
    this.emit('state', this.snapshot());
  }

  setStyle(id) {
    if (BEAT_STYLES[id]) this.styleId = id;
    this.emit('state', this.snapshot());
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  setTrackMuted(trackId, muted) {
    if (muted) this.muted.add(trackId); else this.muted.delete(trackId);
    this.emit('state', this.snapshot());
  }

  /**
   * Posunie fázu bežiaceho beatu tak, aby doby padali na `anchorTime`
   * (+ násobky dĺžky doby). Používa sa pri tap tempe počas hrania.
   */
  realign(anchorTime) {
    if (!this.playing) return;
    const now = this.ctx.currentTime;
    // kroky do nextStepTime sú už naplánované – nesmieme ich zdvojiť
    const notBefore = Math.max(now + 0.03, this.nextStepTime - this.stepDuration / 2);
    this.nextStepTime = this.nextBeatFrom(anchorTime, notBefore);
    // ďalší krok musí byť začiatok doby
    this.stepIndex = Math.ceil(this.stepIndex / STEPS_PER_BEAT) * STEPS_PER_BEAT;
  }

  /** Najbližší čas doby (anchor + k·doba), ktorý je ≥ notBefore. */
  nextBeatFrom(anchor, notBefore) {
    const beat = this.beatDuration;
    const k = Math.ceil((notBefore - anchor) / beat);
    return anchor + k * beat;
  }

  /** Prepočet performance.now() (ms) na čas AudioContextu (s). */
  perfToAudioTime(perfMs) {
    this.ensureContext();
    return this.ctx.currentTime - (performance.now() - perfMs) / 1000;
  }

  /**
   * Plynulá pozícia v dobách (napr. 12.37) – hodí sa na animácie
   * a neskôr na vyhodnocovanie v tanečnej hre.
   */
  getBeatPosition() {
    if (!this.playing || !this.ctx) return 0;
    const stepsAhead = (this.nextStepTime - this.ctx.currentTime) / this.stepDuration;
    return (this.stepIndex - stepsAhead) / STEPS_PER_BEAT;
  }

  snapshot() {
    return {
      playing: this.playing,
      bpm: this.bpm,
      rate: this.rate,
      styleId: this.styleId,
      muted: [...this.muted],
    };
  }

  // ----- Plánovač -----

  schedule() {
    const ctx = this.ctx;
    const lookahead = 0.12;
    // Ak sme zaostali (napr. karta bola na pozadí), preskočíme dopredu,
    // aby sa nenahromadili stovky nôt naraz.
    if (this.nextStepTime < ctx.currentTime - 0.2) {
      const missed = Math.ceil((ctx.currentTime - this.nextStepTime) / this.stepDuration);
      this.stepIndex += missed;
      this.nextStepTime += missed * this.stepDuration;
    }
    while (this.nextStepTime < ctx.currentTime + lookahead) {
      this.playStep(this.stepIndex, this.nextStepTime);
      // vizuál posunieme o výstupnú latenciu (napr. Bluetooth slúchadlá)
      const latency = ctx.outputLatency || 0;
      this.visualQueue.push({ step: this.stepIndex, time: this.nextStepTime + latency });
      this.nextStepTime += this.stepDuration;
      this.stepIndex++;
    }
  }

  /** Vizuálne udalosti posielame v requestAnimationFrame, presne keď zaznejú. */
  visualTick() {
    if (!this.playing) return;
    const now = this.ctx.currentTime;
    while (this.visualQueue.length && this.visualQueue[0].time <= now) {
      const { step, time } = this.visualQueue.shift();
      const stepInBar = step % STEPS_PER_BAR;
      const info = {
        step,
        stepInBar,
        bar: Math.floor(step / STEPS_PER_BAR),
        beat: Math.floor(step / STEPS_PER_BEAT),
        beatInBar: Math.floor(stepInBar / STEPS_PER_BEAT),
        time,
      };
      this.emit('step', info);
      if (stepInBar % STEPS_PER_BEAT === 0) this.emit('beat', info);
    }
    this.rafId = requestAnimationFrame(() => this.visualTick());
  }

  /** Zahrá všetky nástroje pre daný krok. */
  playStep(step, t) {
    const style = this.style;
    if (style.silent) return;
    const stepInBar = step % STEPS_PER_BAR;

    if (style.metronome) {
      if (stepInBar % STEPS_PER_BEAT === 0) this.click(t, stepInBar === 0);
      return;
    }

    const bar = Math.floor(step / STEPS_PER_BAR);
    const chord = parseChord(style.chords[bar % style.chords.length]);
    const on = (track) => !this.muted.has(track);
    const sd = this.stepDuration;

    const k = style.kick[stepInBar];
    if (on('kick') && k !== '.') this.kick(t, k === 'X' ? 1 : 0.9);

    const s = style.snare[stepInBar];
    if (on('snare') && s !== '.') this.snare(t, s === 'X' ? 0.9 : 0.7, style.snareKind);

    const h = style.hat[stepInBar];
    if (on('hat') && h !== '.') {
      // jemný "groove": hi-hat mimo dôby trochu tichší
      const accent = stepInBar % 4 === 0 ? 0.32 : 0.22;
      this.hat(t, h === 'o' ? 0.25 : accent, h === 'o');
    }

    const b = style.bass[stepInBar];
    if (on('bass') && b !== '.') {
      const offset = { x: 0, o: 12, 5: 7, 3: chord.notes[1] - chord.notes[0] }[b] ?? 0;
      this.bass(t, chord.bass + offset, style.bassLen * sd, style.bassKind);
    }

    const sy = style.synth[stepInBar];
    if (on('synth') && sy !== '.') {
      if (sy === 'x') this.synth(t, chord.notes, sd * 1.5, style.synthKind, 0.16);
      else if (sy === 'p') this.synth(t, chord.notes, sd * STEPS_PER_BAR, 'pad', 0.12);
      else if (sy === 'a') {
        // arpeggio: tóny akordu hore a dole (0,1,2,1+oktáva...)
        const pattern = [0, 1, 2, 3, 2, 1];
        const idx = pattern[step % pattern.length];
        const note = idx === 3 ? chord.notes[0] + 12 : chord.notes[idx];
        this.synth(t, [note + 12], sd * 0.9, style.synthKind, 0.12);
      }
    }
  }

  // ---------- Nástroje (syntéza) ----------

  /** Pomocník: obálka hlasitosti attack → exponenciálny dozvuk. */
  env(gainNode, t, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  noiseSource(t, dur) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    // náhodný začiatok v bufferi, aby každý úder znel trochu inak
    src.start(t, Math.random() * 0.5, dur + 0.05);
    return src;
  }

  kick(t, vol) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    this.env(g, t, vol, 0.002, 0.38);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  snare(t, vol, kind = 'snare') {
    const ctx = this.ctx;
    if (kind === 'rim') {
      // jemný "rimshot" do baladických beatov
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(820, t);
      this.env(g, t, vol * 0.5, 0.001, 0.05);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.08);
      return;
    }

    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const src = this.noiseSource(t, 0.25);

    if (kind === 'clap') {
      // tlesknutie = 3 rýchle záblesky šumu
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.9;
      const gg = g.gain;
      gg.setValueAtTime(0.0001, t);
      for (let i = 0; i < 3; i++) {
        const ti = t + i * 0.011;
        gg.setValueAtTime(vol, ti);
        gg.exponentialRampToValueAtTime(vol * 0.2, ti + 0.009);
      }
      gg.setValueAtTime(vol * 0.8, t + 0.034);
      gg.exponentialRampToValueAtTime(0.0001, t + 0.22);
    } else {
      filter.type = 'highpass';
      filter.frequency.value = 1200;
      this.env(g, t, vol * 0.8, 0.001, 0.18);
      // telo snare bubna
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      this.env(og, t, vol * 0.5, 0.001, 0.1);
      osc.connect(og).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.15);
    }
    src.connect(filter).connect(g).connect(this.master);
  }

  hat(t, vol, open) {
    const ctx = this.ctx;
    const decay = open ? 0.22 : 0.045;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7500;
    const g = ctx.createGain();
    this.env(g, t, vol, 0.001, decay);
    this.noiseSource(t, decay).connect(filter).connect(g).connect(this.master);
  }

  bass(t, midi, dur, kind) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const freq = midiToFreq(midi);

    if (kind === '808') {
      // 808: sínus s krátkym "skĺznutím" z vyššieho tónu
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 1.5, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
      this.env(g, t, 0.8, 0.005, Math.max(0.2, dur));
      osc.connect(g).connect(this.master);
    } else if (kind === 'sub') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      this.env(g, t, 0.5, 0.02, Math.max(0.2, dur));
      osc.connect(g).connect(this.master);
    } else {
      // pílová vlna cez dolnopriepustný filter s obálkou
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 6;
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(220, t + dur);
      this.env(g, t, 0.35, 0.004, Math.max(0.12, dur));
      osc.connect(filter).connect(g).connect(this.master);
    }
    osc.start(t);
    osc.stop(t + dur + 0.4);
  }

  /** Akord alebo jeden tón. kind: 'pluck' | 'pad' | 'super'. */
  synth(t, notes, dur, kind, vol) {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const g = ctx.createGain();
    filter.connect(g).connect(this.master);

    let detunes;
    let wave;
    let end;
    if (kind === 'pad') {
      detunes = [-8, 8];
      wave = 'sawtooth';
      filter.frequency.value = 1100;
      const gg = g.gain;
      gg.setValueAtTime(0.0001, t);
      gg.linearRampToValueAtTime(vol, t + 0.35);
      gg.setValueAtTime(vol, t + dur * 0.8);
      gg.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
      end = t + dur + 0.35;
    } else if (kind === 'super') {
      detunes = [-14, 0, 14];
      wave = 'sawtooth';
      filter.frequency.setValueAtTime(5000, t);
      filter.frequency.exponentialRampToValueAtTime(900, t + dur);
      this.env(g, t, vol * 0.8, 0.003, dur + 0.05);
      end = t + dur + 0.1;
    } else {
      detunes = [0, 7];
      wave = 'square';
      filter.frequency.setValueAtTime(3200, t);
      filter.frequency.exponentialRampToValueAtTime(500, t + 0.25);
      this.env(g, t, vol, 0.003, Math.max(0.18, dur));
      end = t + Math.max(0.18, dur) + 0.05;
    }

    const perVoice = 1 / Math.sqrt(notes.length * detunes.length);
    for (const midi of notes) {
      for (const cents of detunes) {
        const osc = ctx.createOscillator();
        const vg = ctx.createGain();
        vg.gain.value = perVoice;
        osc.type = wave;
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = cents;
        osc.connect(vg).connect(filter);
        osc.start(t);
        osc.stop(end);
      }
    }
  }

  click(t, accent) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = accent ? 1760 : 1100;
    this.env(g, t, accent ? 0.35 : 0.22, 0.001, 0.035);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}

/** Jediný zdieľaný beat engine pre celú appku. */
export const beatEngine = new BeatEngine();

// =========================================================
// Tap tempo – dievča ťuká do rytmu piesne, ktorá hrá inde
// (napr. Spotify), a appka z toho vypočíta BPM aj fázu dôb.
// =========================================================

export class TapTempo {
  constructor({ maxTaps = 12, resetAfterMs = 2000 } = {}) {
    this.maxTaps = maxTaps;
    this.resetAfterMs = resetAfterMs;
    this.taps = [];
  }

  reset() {
    this.taps = [];
  }

  /**
   * Zaznamená ťuknutie (čas v ms z performance.now()).
   * Vráti { count, bpm, intervalMs, lastBeatMs } – bpm je null, kým nie sú aspoň 2 ťuknutia.
   */
  tap(now = performance.now()) {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && now - last > this.resetAfterMs) this.taps = [];

    // Ak je nový interval úplne mimo (> o 45 % odlišný od mediánu),
    // dievča asi zmenilo pieseň alebo zaváhalo – začneme od predošlého ťuknutia.
    if (this.taps.length >= 3) {
      const med = median(intervals(this.taps));
      const gap = now - last;
      if (Math.abs(gap - med) / med > 0.45) this.taps = [last];
    }

    this.taps.push(now);
    if (this.taps.length > this.maxTaps) this.taps.shift();

    const n = this.taps.length;
    if (n < 2) return { count: n, bpm: null, intervalMs: null, lastBeatMs: now };

    // Lineárna regresia t_i = a + b·i → b je dĺžka doby, a + b·(n−1) je
    // "vyhladený" čas posledného ťuknutia (presnejší ako surové ťuknutie).
    const meanI = (n - 1) / 2;
    const meanT = this.taps.reduce((s, t) => s + t, 0) / n;
    let num = 0;
    let den = 0;
    this.taps.forEach((t, i) => {
      num += (i - meanI) * (t - meanT);
      den += (i - meanI) ** 2;
    });
    const b = num / den;
    const a = meanT - b * meanI;
    return {
      count: n,
      bpm: 60000 / b,
      intervalMs: b,
      lastBeatMs: a + b * (n - 1),
    };
  }
}

function intervals(times) {
  const out = [];
  for (let i = 1; i < times.length; i++) out.push(times[i] - times[i - 1]);
  return out;
}

function median(values) {
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
