// =========================================================
// pitch.js – mikrofón, detekcia výšky tónu a záznam zvuku
//
// Bez knižníc: výška tónu sa hľadá autokoreláciou (variant YIN),
// záznam ide cez ScriptProcessor (funguje aj v starších prehliadačoch).
// Zvuk z mikrofónu sa spracúva len tu v prehliadači, nikam sa neposiela.
// =========================================================

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B', 'H']; // po slovensky H (a B = Bb)

export function freqToMidi(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Meno tónu po slovensky, napr. "E" alebo "C#". */
export function noteName(midi) {
  return NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12];
}

/**
 * Posunie tón o celé oktávy čo najbližšie k cieľu. Deti aj dospelí
 * spievajú pohodlne v inej oktáve – rátame to ako správne.
 */
export function foldToOctave(midi, target) {
  return midi + 12 * Math.round((target - midi) / 12);
}

/**
 * Výška tónu v buffri (YIN – kumulatívna normalizovaná diferenčná funkcia).
 * Vracia { freq, clarity 0…1 } alebo null (ticho / šum / nejasný tón).
 */
export function detectPitch(buf, sampleRate, { minFreq = 90, maxFreq = 1100, threshold = 0.15 } = {}) {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.012) return null; // ticho

  const maxLag = Math.min(Math.floor(sampleRate / minFreq), Math.floor(n / 2));
  const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
  const win = n - maxLag;
  const d = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    for (let i = 0; i < win; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // normalizácia: cmnd[tau] = d[tau] * tau / súčet d[1..tau]
  const cmnd = new Float32Array(maxLag + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }

  // prvé údolie pod prahom (zabraňuje chybe o oktávu nižšie)
  let tau = -1;
  for (let t = minLag; t < maxLag; t++) {
    if (cmnd[t] < threshold) {
      while (t + 1 < maxLag && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau === -1) {
    // žiadne jasné údolie – zoberieme najlepšie, ak je aspoň trochu jasné
    let best = minLag;
    for (let t = minLag; t < maxLag; t++) if (cmnd[t] < cmnd[best]) best = t;
    if (cmnd[best] > 0.3) return null;
    tau = best;
  }

  // parabolická interpolácia pre presnosť pod jeden vzorka
  let better = tau;
  if (tau > 1 && tau < maxLag) {
    const a = cmnd[tau - 1];
    const b = cmnd[tau];
    const c = cmnd[tau + 1];
    const denom = a - 2 * b + c;
    if (denom !== 0) better = tau + (a - c) / (2 * denom);
  }
  return { freq: sampleRate / better, clarity: 1 - cmnd[tau] };
}

// ---------- Mikrofón ----------

/** Zvládne tento prehliadač mikrofón? { ok, reason } */
export function micSupport() {
  if (new URLSearchParams(location.search).has('fakemic')) return { ok: true, reason: '' };
  if (!window.isSecureContext) {
    return { ok: false, reason: 'Mikrofón funguje len cez https:// (napr. GitHub Pages) alebo na localhost.' };
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { ok: false, reason: 'Tento prehliadač nevie zapnúť mikrofón.' };
  }
  return { ok: true, reason: '' };
}

export function micErrorMessage(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Mikrofón nie je povolený. Ťukni na ikonku zámku pri adrese stránky a povoľ mikrofón, potom to skús znova.';
  }
  if (name === 'NotFoundError') return 'Nenašla som žiadny mikrofón.';
  if (name === 'NotReadableError') return 'Mikrofón práve používa iná appka. Zavri ju a skús znova.';
  return 'Mikrofón sa nepodarilo zapnúť' + (err && err.message ? ` (${err.message})` : '') + '.';
}

/**
 * Vstup z mikrofónu: výška tónu, hlasitosť a záznam.
 * S ?fakemic v adrese sa namiesto mikrofónu použije generovaný tón
 * (setFakeMidi) – na testovanie bez mikrofónu.
 */
export class MicInput {
  constructor(ctx) {
    this.ctx = ctx;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.buf = null;
    this.recorder = null;
    this.chunks = null;
    this.recording = false;
    this.fakeOsc = null;
    this.fakeGain = null;
  }

  async start() {
    const ctx = this.ctx;
    if (new URLSearchParams(location.search).has('fakemic')) {
      this.fakeOsc = ctx.createOscillator();
      this.fakeOsc.type = 'triangle';
      this.fakeGain = ctx.createGain();
      this.fakeGain.gain.value = 0;
      this.fakeOsc.connect(this.fakeGain);
      this.fakeOsc.start();
      this.source = this.fakeGain;
    } else {
      // bez automatickej úpravy hlasu – lepšie pre rozpoznanie tónu
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      this.source = ctx.createMediaStreamSource(this.stream);
    }
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.buf = new Float32Array(this.analyser.fftSize);
    this.source.connect(this.analyser);

    // záznam: ScriptProcessor musí byť pripojený na výstup, inak nebeží (Safari)
    this.recorder = ctx.createScriptProcessor(4096, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    this.source.connect(this.recorder);
    this.recorder.connect(mute);
    mute.connect(ctx.destination);
    this.recorder.onaudioprocess = (e) => {
      if (!this.recording) return;
      this.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    };
  }

  /** Iba pre ?fakemic: zahrá tón (MIDI) alebo ticho (null). */
  setFakeMidi(midi) {
    if (!this.fakeOsc) return;
    const t = this.ctx.currentTime;
    if (midi === null) {
      this.fakeGain.gain.setTargetAtTime(0, t, 0.01);
    } else {
      this.fakeOsc.frequency.setTargetAtTime(midiToFreq(midi), t, 0.01);
      this.fakeGain.gain.setTargetAtTime(0.3, t, 0.01);
    }
  }

  get isFake() {
    return !!this.fakeOsc;
  }

  /** Aktuálna výška: { midi, freq, clarity } alebo null. */
  readPitch() {
    if (!this.analyser) return null;
    if (this.analyser.getFloatTimeDomainData) {
      this.analyser.getFloatTimeDomainData(this.buf);
    } else {
      // veľmi staré Safari
      const bytes = new Uint8Array(this.buf.length);
      this.analyser.getByteTimeDomainData(bytes);
      for (let i = 0; i < bytes.length; i++) this.buf[i] = (bytes[i] - 128) / 128;
    }
    const p = detectPitch(this.buf, this.ctx.sampleRate);
    return p ? { midi: freqToMidi(p.freq), freq: p.freq, clarity: p.clarity } : null;
  }

  /** Hlasitosť 0…1 (z posledného readPitch). */
  level() {
    if (!this.buf) return 0;
    let peak = 0;
    for (let i = 0; i < this.buf.length; i += 4) peak = Math.max(peak, Math.abs(this.buf[i]));
    return Math.min(1, peak * 1.5);
  }

  startRecording() {
    this.chunks = [];
    this.recording = true;
  }

  /** Ukončí záznam a vráti AudioBuffer (mono) alebo null. */
  stopRecording() {
    this.recording = false;
    const chunks = this.chunks || [];
    this.chunks = null;
    const length = chunks.reduce((a, c) => a + c.length, 0);
    if (!length) return null;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let offset = 0;
    for (const c of chunks) { data.set(c, offset); offset += c.length; }
    return buffer;
  }

  /** Dĺžka práve prebiehajúceho záznamu v sekundách. */
  recordedSeconds() {
    if (!this.chunks) return 0;
    return this.chunks.reduce((a, c) => a + c.length, 0) / this.ctx.sampleRate;
  }

  stop() {
    this.recording = false;
    if (this.recorder) { this.recorder.onaudioprocess = null; this.recorder.disconnect(); }
    if (this.source) this.source.disconnect();
    if (this.fakeOsc) this.fakeOsc.stop();
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser = null;
  }
}
