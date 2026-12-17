// =========================================================
// effects.js – efekty na nahrávku (ozvena, sála, robot…),
// prehrávanie a uloženie do súboru WAV v zariadení.
//
// Ten istý reťazec efektov sa použije na prehratie (AudioContext)
// aj na výrobu súboru (OfflineAudioContext), takže súbor znie
// presne ako to, čo počula.
// =========================================================

export const EFFECTS = [
  { id: 'none', label: 'Bez efektu', emoji: '🎤' },
  { id: 'echo', label: 'Ozvena', emoji: '🏔️', tail: 2.5 },
  { id: 'hall', label: 'Koncertná sála', emoji: '🏟️', tail: 2.5 },
  { id: 'robot', label: 'Robot', emoji: '🤖' },
  { id: 'chipmunk', label: 'Veverička', emoji: '🐿️', rate: 1.4 },
  { id: 'bear', label: 'Medveď', emoji: '🐻', rate: 0.75 },
];

export const EFFECT_BY_ID = {};
for (const e of EFFECTS) EFFECT_BY_ID[e.id] = e;

/** Umelá ozvena miestnosti: šum, ktorý postupne doznieva. */
function impulseResponse(ctx, seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/** Zapojí efekt medzi input a output. Vracia zoznam oscilátorov na spustenie. */
function connectEffect(ctx, input, output, id) {
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  switch (id) {
    case 'echo': {
      input.connect(output);
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.3;
      const feedback = gain(0.42);
      const wet = gain(0.55);
      input.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);
      wet.connect(output);
      return [];
    }
    case 'hall': {
      const conv = ctx.createConvolver();
      conv.buffer = impulseResponse(ctx, 2.4, 2.8);
      const dry = gain(0.8);
      const wet = gain(0.5);
      input.connect(dry);
      dry.connect(output);
      input.connect(conv);
      conv.connect(wet);
      wet.connect(output);
      return [];
    }
    case 'robot': {
      // kruhová modulácia: hlas sa násobí tónom 50 Hz → kovový robotí hlas
      const ring = gain(0);
      const osc = ctx.createOscillator();
      osc.frequency.value = 50;
      const depth = gain(1);
      osc.connect(depth);
      depth.connect(ring.gain);
      input.connect(ring);
      // krátka spätná väzba dodá "plechový" zvuk
      const comb = ctx.createDelay(0.1);
      comb.delayTime.value = 0.011;
      const fb = gain(0.5);
      ring.connect(output);
      ring.connect(comb);
      comb.connect(fb);
      fb.connect(output);
      output.gain.value = 1.6; // modulácia stlmí hlas, trochu ho zosilníme
      return [osc];
    }
    default:
      input.connect(output);
      return [];
  }
}

/** Zosilnenie, aby tichá nahrávka znela dosť nahlas (max 4×). */
function normalizeGain(buffer) {
  const d = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  return peak > 0 ? Math.min(4, 0.9 / peak) : 1;
}

/**
 * Prehrá nahrávku s efektom. Vracia { stop(), duration, onended }.
 */
export function playWithEffect(ctx, buffer, effectId) {
  const fx = EFFECT_BY_ID[effectId] || EFFECTS[0];
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = fx.rate || 1;
  const pre = ctx.createGain();
  pre.gain.value = normalizeGain(buffer);
  const out = ctx.createGain();
  src.connect(pre);
  const oscs = connectEffect(ctx, pre, out, fx.id);
  out.connect(ctx.destination);
  const t = ctx.currentTime + 0.05;
  oscs.forEach((o) => o.start(t));
  src.start(t);
  const handle = {
    duration: buffer.duration / (fx.rate || 1),
    onended: null,
    stop() {
      try { src.stop(); } catch (err) { /* už skončilo */ }
      oscs.forEach((o) => { try { o.stop(); } catch (err) { /* nič */ } });
      // dozvuk (ozvena) utneme
      out.disconnect();
    },
  };
  src.onended = () => {
    // necháme doznieť ozvenu, potom uvoľníme
    setTimeout(() => { oscs.forEach((o) => { try { o.stop(); } catch (err) { /* nič */ } }); out.disconnect(); }, (fx.tail || 0) * 1000);
    if (handle.onended) handle.onended();
  };
  return handle;
}

/** Vyrobí z nahrávky s efektom nový AudioBuffer (offline, rýchlejšie ako v reálnom čase). */
export function renderWithEffect(buffer, effectId) {
  const fx = EFFECT_BY_ID[effectId] || EFFECTS[0];
  const rate = fx.rate || 1;
  const sr = buffer.sampleRate;
  const length = Math.ceil((buffer.duration / rate + (fx.tail || 0.2)) * sr);
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const octx = new Offline(1, length, sr);
  const src = octx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const pre = octx.createGain();
  pre.gain.value = normalizeGain(buffer);
  const out = octx.createGain();
  src.connect(pre);
  const oscs = connectEffect(octx, pre, out, fx.id);
  out.connect(octx.destination);
  oscs.forEach((o) => o.start(0));
  src.start(0);
  // oncomplete funguje aj v starších prehliadačoch (startRendering bez Promise)
  return new Promise((resolve, reject) => {
    octx.oncomplete = (e) => resolve(e.renderedBuffer);
    try {
      const p = octx.startRendering();
      if (p && p.catch) p.catch(reject);
    } catch (err) {
      reject(err);
    }
  });
}

/** AudioBuffer → súbor WAV (16-bit, mono). */
export function encodeWav(buffer) {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const bytes = 44 + data.length * 2;
  const view = new DataView(new ArrayBuffer(bytes));
  const text = (offset, s) => { for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i)); };
  text(0, 'RIFF');
  view.setUint32(4, bytes - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);       // dĺžka fmt bloku
  view.setUint16(20, 1, true);        // PCM
  view.setUint16(22, 1, true);        // mono
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);   // bajtov za sekundu
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);       // bitov na vzorku
  text(36, 'data');
  view.setUint32(40, data.length * 2, true);
  let o = 44;
  for (let i = 0; i < data.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, data[i]));
    view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}

/** Ponúkne súbor na stiahnutie do zariadenia. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Jednoduchý syntezátor na prehranie melódie (vzor, ktorý sa spieva). */
export function playNote(ctx, midi, when, duration, volume = 0.25) {
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.value = freq * 2;
  const g = ctx.createGain();
  const g2 = ctx.createGain();
  g2.gain.value = 0.2;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(volume, when + 0.03);
  g.gain.setValueAtTime(volume, when + Math.max(0.05, duration - 0.08));
  g.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(g);
  sub.connect(g2);
  g2.connect(g);
  g.connect(ctx.destination);
  osc.start(when);
  sub.start(when);
  osc.stop(when + duration + 0.05);
  sub.stop(when + duration + 0.05);
  return { stop() { try { osc.stop(); sub.stop(); } catch (err) { /* nič */ } } };
}
