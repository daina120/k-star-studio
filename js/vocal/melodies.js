// =========================================================
// melodies.js – krátke originálne melódie na spievanie
// a vyhodnotenie, ako presne ich speváčka trafila.
//
// Nota = [MIDI tón, dĺžka v dobách]. 60 = c1 (stredné C).
// Melódie sú v pohodlnom rozsahu detského hlasu (c1 – a1)
// a dajú sa posunúť vyššie/nižšie (transpose).
// =========================================================

export const MELODIES = [
  {
    id: 'stars', name: 'Hviezdička', emoji: '✨', bpm: 84,
    notes: [[60, 1], [64, 1], [67, 1], [72, 1], [67, 1], [64, 1], [60, 2]],
  },
  {
    id: 'stairs', name: 'Schody na pódium', emoji: '🪜', bpm: 80,
    notes: [[60, 1], [62, 1], [64, 1], [65, 1], [67, 2]],
  },
  {
    id: 'echo', name: 'Ozvena', emoji: '🏔️', bpm: 84,
    notes: [[67, 1], [64, 1], [67, 1], [64, 1], [62, 1], [60, 2]],
  },
  {
    id: 'fans', name: 'Fanúšikovia volajú', emoji: '📣', bpm: 88,
    notes: [[64, 1], [64, 1], [67, 1], [69, 1], [67, 1], [64, 1], [62, 2]],
  },
  {
    id: 'lightstick', name: 'Lightstick svieti', emoji: '💡', bpm: 80,
    notes: [[60, 1], [67, 2], [65, 1], [64, 1], [62, 1], [60, 2]],
  },
  {
    id: 'debut', name: 'Deň debutu', emoji: '🎉', bpm: 84,
    notes: [[62, 1], [65, 1], [69, 2], [67, 1], [65, 1], [64, 1], [62, 2]],
  },
];

export const MELODY_BY_ID = {};
for (const m of MELODIES) MELODY_BY_ID[m.id] = m;

export const TRANSPOSE = [
  { id: -4, label: '⬇️ Nižšie' },
  { id: 0, label: '🎵 Normálne' },
  { id: 4, label: '⬆️ Vyššie' },
];

export const COUNT_IN_BEATS = 4;

/** Noty s časom: [{ midi, start, beats }] v dobách od začiatku melódie. */
export function timedNotes(melody, transpose = 0) {
  let t = 0;
  return melody.notes.map(([midi, beats]) => {
    const note = { midi: midi + transpose, start: t, beats };
    t += beats;
    return note;
  });
}

export function melodyLength(melody) {
  return melody.notes.reduce((a, n) => a + n[1], 0);
}

// ---------- Hodnotenie ----------

// Odchýlka v centoch (100 centov = poltón) → body za jeden snímok
function frameScore(cents) {
  const c = Math.abs(cents);
  if (c <= 50) return 1;     // trafené
  if (c <= 100) return 0.6;  // skoro
  if (c <= 160) return 0.3;
  return 0;
}

export const NOTE_GRADES = [
  { id: 'perfect', label: 'Perfect!', min: 0.7, emoji: '🌟' },
  { id: 'great', label: 'Great!', min: 0.5, emoji: '💜' },
  { id: 'good', label: 'Good', min: 0.3, emoji: '🙂' },
  { id: 'miss', label: 'Skoro! 💪', min: 0, emoji: '💪' },
];

export function noteGrade(score) {
  return NOTE_GRADES.find((g) => score >= g.min);
}

/**
 * Jedno zaspievanie melódie. Volaj add(pos, midi) v každom snímku
 * (pos = doba od začiatku melódie, midi = hlas alebo null).
 */
export class SingSession {
  constructor(melody, transpose = 0) {
    this.notes = timedNotes(melody, transpose).map((n) => Object.assign(n, { sum: 0, frames: 0 }));
    this.length = melodyLength(melody);
  }

  /** Nota, ktorá znie v čase pos (alebo null). */
  noteAt(pos) {
    return this.notes.find((n) => pos >= n.start && pos < n.start + n.beats) || null;
  }

  add(pos, midi) {
    const note = this.noteAt(pos);
    if (!note) return null;
    // začiatok noty (prvých 25 %) nerátame – hlas sa ešte "dolaďuje"
    if (pos < note.start + note.beats * 0.25) return null;
    note.frames++;
    if (midi === null) return { note, cents: null, hit: false };
    const cents = (foldMidi(midi, note.midi) - note.midi) * 100;
    const s = frameScore(cents);
    note.sum += s;
    return { note, cents, hit: s >= 1 };
  }

  /** Výsledok: { accuracy 0…1, grades: [id hodnotenia pre každú notu] }. */
  result() {
    const scores = this.notes.map((n) => (n.frames ? n.sum / n.frames : 0));
    const accuracy = scores.reduce((a, b) => a + b, 0) / (scores.length || 1);
    return { accuracy, scores, grades: scores.map((s) => noteGrade(s).id) };
  }
}

function foldMidi(midi, target) {
  return midi + 12 * Math.round((target - midi) / 12);
}
