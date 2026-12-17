// =========================================================
// game.js – tanečná hra: noty (karty pohybov) na dobách, hodnotenie
// Perfect / Great / Good / Miss, combo a skóre.
//
// Nemá nič s obrazovkou – dostáva pozíciu v dobách (z beatEngine)
// a telo z kamery alebo ťuknutia a vracia hodnotenia.
// =========================================================

import { MOVE_BY_ID, moveVariants, scorePose } from './moves.js';
import { REST } from './figure.js';

export const COUNT_IN_BEATS = 8;   // 2 takty na prípravu (odpočítanie 3-2-1)
export const NOTE_SPACING = 4;     // jedna karta pohybu na takt

// Hranice skóre zhody pózy (0…1). Ladené veľkoryso pre deti.
export const GRADES = {
  perfect: { label: 'Perfect!', points: 1000, minScore: 0.78, maxTapOffset: 0.12 },
  great:   { label: 'Great!', points: 700, minScore: 0.6, maxTapOffset: 0.22 },
  good:    { label: 'Good', points: 400, minScore: 0.42, maxTapOffset: 0.38 },
  miss:    { label: 'Skoro! 💪', points: 0, minScore: 0, maxTapOffset: Infinity },
};
const GRADE_ORDER = ['perfect', 'great', 'good', 'miss'];

// Okno okolo doby, kedy má póza byť (v dobách). Neskôr je viac miesta,
// lebo deti (aj kamera) reagujú trochu oneskorene.
const WINDOW_BEFORE = 0.5;
const WINDOW_AFTER = 0.9;
// Keď kamera nevidí, čo treba (napr. nohy mimo záberu), nechceme trestať
const UNSEEN_SCORE = 0.5;

/** Predvolená choreografia (kým si vo fáze 4 nespraví vlastné). */
export const DEFAULT_CHOREO = [
  'arms_up', 'clap', 'point_left', 'point_right',
  'wave', 'hip_sway', 'finger_heart', 'clap',
  'step_touch', 'big_heart', 'arms_up', 'pose',
];

export function gradeForScore(score) {
  return GRADE_ORDER.find((g) => score >= GRADES[g].minScore);
}

function gradeForTap(offset) {
  return GRADE_ORDER.find((g) => Math.abs(offset) <= GRADES[g].maxTapOffset);
}

export class DanceGame {
  /**
   * @param {(string|null)[]} moveIds – pohyb na každý takt (null = prázdny takt)
   * @param {'camera'|'tap'} input – kamera alebo ťukanie do rytmu
   */
  constructor(moveIds, input = 'camera') {
    this.input = input;
    // prázdny takt (null) = oddych, karta tam nie je, ale čas plynie
    this.notes = moveIds.map((id, i) => {
      const move = MOVE_BY_ID[id];
      if (!move) return null;
      const hit = COUNT_IN_BEATS + i * NOTE_SPACING;
      const variants = moveVariants(move);
      return {
        index: i,
        move,
        hit,
        variants,
        best: variants.map(() => move.poses.map(() => 0)),
        unseen: 0,
        start: hit - WINDOW_BEFORE,
        end: hit + move.poses.length - 1 + WINDOW_AFTER,
        grade: null,
        score: 0,
      };
    }).filter(Boolean);
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    const last = this.notes[this.notes.length - 1];
    this.endBeat = last ? last.end + 2 : COUNT_IN_BEATS;
  }

  get finished() {
    return this.notes.every((n) => n.grade);
  }

  /**
   * Zavolaj v každom snímku. `body` = telo z kamery (alebo null).
   * Vracia zoznam nových hodnotení [{ note, grade }].
   */
  update(pos, body) {
    const results = [];
    for (const note of this.notes) {
      if (note.grade) continue;
      if (this.input === 'camera' && pos >= note.start && pos <= note.end) this.observe(note, pos, body);
      if (pos > note.end) results.push(this.judge(note));
    }
    return results;
  }

  /** Zapamätá si najlepšiu zhodu každej kľúčovej pózy v jej okne. */
  observe(note, pos, body) {
    note.variants.forEach((poses, v) => {
      poses.forEach((pose, i) => {
        const t = note.hit + i;
        if (pos < t - WINDOW_BEFORE || pos > t + WINDOW_AFTER) return;
        const r = scorePose(body, pose);
        const s = body && r.coverage < 0.3 ? Math.max(r.score, UNSEEN_SCORE) : r.score;
        if (body && r.coverage < 0.3) note.unseen++;
        if (s > note.best[v][i]) note.best[v][i] = s;
      });
    });
  }

  judge(note) {
    if (this.input === 'camera') {
      const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
      note.score = Math.max(...note.best.map(avg));
      note.grade = gradeForScore(note.score);
    } else {
      note.grade = 'miss'; // neťukla včas
    }
    return this.applyGrade(note);
  }

  /** Ťuknutie do rytmu (režim bez kamery). Vracia hodnotenie alebo null. */
  tap(pos) {
    let target = null;
    for (const note of this.notes) {
      if (note.grade) continue;
      if (Math.abs(pos - note.hit) <= 0.6 && (!target || Math.abs(pos - note.hit) < Math.abs(pos - target.hit))) target = note;
    }
    if (!target) return null;
    target.grade = gradeForTap(pos - target.hit);
    return this.applyGrade(target);
  }

  applyGrade(note) {
    const g = note.grade;
    this.counts[g]++;
    if (g === 'miss') {
      this.combo = 0;
    } else {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      // combo pridáva až +50 %
      this.score += Math.round(GRADES[g].points * (1 + Math.min(this.combo - 1, 10) * 0.05));
    }
    return { note, grade: g };
  }

  /** Najlepšie možné skóre (na hviezdičky vo výsledkoch). */
  get maxScore() {
    let total = 0;
    this.notes.forEach((n, i) => { total += Math.round(GRADES.perfect.points * (1 + Math.min(i, 10) * 0.05)); });
    return total;
  }

  /**
   * Póza, ktorú má panáčik práve ukazovať (plynulo medzi kľúčovými pózami).
   * Do pózy dorazí presne na dobu, keď sa vyhodnocuje.
   */
  coachPose(pos) {
    const frames = [{ beat: -Infinity, pose: REST }];
    for (const note of this.notes) {
      note.move.poses.forEach((pose, i) => frames.push({ beat: note.hit + i, pose }));
    }
    frames.push({ beat: this.endBeat - 1, pose: REST });
    return poseAt(frames, pos);
  }
}

const TRANSITION = 0.6; // koľko dôb trvá presun do ďalšej pózy

/** Póza v čase pos z kľúčových snímok [{ beat, pose }]. */
export function poseAt(frames, pos) {
  let k = 0;
  while (k + 1 < frames.length && frames[k + 1].beat <= pos) k++;
  const cur = frames[k];
  const next = frames[k + 1];
  if (!next) return { from: cur.pose, to: cur.pose, t: 0 };
  const t = (pos - (next.beat - TRANSITION)) / TRANSITION;
  if (t <= 0) return { from: cur.pose, to: cur.pose, t: 0 };
  const e = Math.min(1, t);
  return { from: cur.pose, to: next.pose, t: e * e * (3 - 2 * e) };
}
