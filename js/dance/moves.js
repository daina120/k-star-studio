// =========================================================
// moves.js – knižnica tanečných pohybov a ich vyhodnotenie
//
// Pohyb = 1 až 3 kľúčové pózy. Každá póza má:
//   arms / legs / lean – uhly pre panáčika (pozri figure.js),
//   match – čo sa z nej porovnáva s kamerou:
//     { seg: 'LUA' }            uhol segmentu (cieľ sa vezme z arms/legs)
//                               LUA/RUA = rameno, LFA/RFA = predlaktie,
//                               LTH/RTH = stehno, LSH/RSH = lýtko
//     { check: 'handsTogether' } špeciálne kontroly (CHECKS nižšie)
//   Voliteľne w (váha, predvolene 1) a tol: [plný bod, nula] v stupňoch.
//   Časti s w ≥ 1 sú "hlavné": keď niektorá z nich vôbec nesedí,
//   celé skóre sa zníži (inak by napr. státie dostalo body za Pose).
//
// mirrorOk: true = pohyb sa smie robiť ľavou aj pravou rukou.
// L = ľavá strana tanečníčky (na obrazovke v zrkadle vľavo).
// =========================================================

import { BODY, fullPose } from './figure.js';

// Predvolená tolerancia uhla: do 24° plný bod, od 68° nula.
// Je zámerne veľkorysá – má to byť zábava, nie skúška.
const DEFAULT_TOL = [24, 68];

const HAND_ON_HIP = [-60, -125];

export const MOVES = [
  {
    id: 'arms_up', name: 'Arms Up', emoji: '🙌',
    hint: 'Obe ruky vystri hore do písmena V.',
    poses: [{
      arms: { L: [62, 64], R: [62, 64] },
      match: [{ seg: 'LUA' }, { seg: 'LFA' }, { seg: 'RUA' }, { seg: 'RFA' }, { check: 'handsAboveHead', w: 0.7 }],
    }],
  },
  {
    id: 'finger_heart', name: 'Finger Heart', emoji: '🫰',
    hint: 'Jednu ruku daj nad hlavu a prstami sprav malé srdiečko.',
    mirrorOk: true,
    poses: [{
      arms: { L: [75, 150] },
      match: [
        { seg: 'LUA', tol: [28, 70] },
        { seg: 'LFA', tol: [32, 80] },
        { check: 'handAboveHead', side: 'L', w: 1.2 },
        { seg: 'RUA', w: 0.6, tol: [40, 90] },
      ],
    }],
  },
  {
    id: 'point_left', name: 'Point Left', emoji: '👈',
    hint: 'Ľavou rukou ukáž do strany, ako keby si ukazovala na fanúšikov.',
    poses: [{
      arms: { L: [2, 0] },
      match: [{ seg: 'LUA' }, { seg: 'LFA', tol: [30, 75] }, { seg: 'RUA', w: 0.4, tol: [35, 80] }],
    }],
  },
  {
    id: 'point_right', name: 'Point Right', emoji: '👉',
    hint: 'Pravou rukou ukáž do strany.',
    poses: [{
      arms: { R: [2, 0] },
      match: [{ seg: 'RUA' }, { seg: 'RFA', tol: [30, 75] }, { seg: 'LUA', w: 0.4, tol: [35, 80] }],
    }],
  },
  {
    id: 'wave', name: 'Wave', emoji: '👋',
    hint: 'Zdvihni ruku a mávaj fanúšikom zo strany na stranu.',
    mirrorOk: true,
    poses: [
      { arms: { L: [18, 62] }, match: [{ seg: 'LUA', tol: [30, 75] }, { seg: 'LFA', tol: [20, 55] }, { seg: 'RUA', w: 0.6, tol: [40, 90] }] },
      { arms: { L: [18, 118] }, match: [{ seg: 'LUA', tol: [30, 75] }, { seg: 'LFA', tol: [20, 55] }, { seg: 'RUA', w: 0.6, tol: [40, 90] }] },
    ],
  },
  {
    id: 'clap', name: 'Clap', emoji: '👏',
    hint: 'Tlesknite! Dlane pred hrudníkom.',
    poses: [{
      arms: { L: [-55, 172], R: [-55, 172] },
      match: [{ check: 'handsTogether', w: 2 }, { check: 'handsBelowHead' }],
    }],
  },
  {
    id: 'hip_sway', name: 'Hip Sway', emoji: '💃',
    hint: 'Ruky v bok a boky vyhoď do jednej strany, potom do druhej.',
    poses: [
      { arms: { L: HAND_ON_HIP, R: HAND_ON_HIP }, lean: 9, match: [{ check: 'lean', dir: 1 }] },
      { arms: { L: HAND_ON_HIP, R: HAND_ON_HIP }, lean: -9, match: [{ check: 'lean', dir: -1 }] },
    ],
  },
  {
    id: 'step_touch', name: 'Step Touch', emoji: '👣',
    hint: 'Krok do strany a prisuň, raz doľava, raz doprava.',
    poses: [
      { arms: { L: [-35, -60], R: [-60, -100] }, legs: { L: [-70, -74] }, match: [{ check: 'footOut', side: 'L' }] },
      { arms: { L: [-60, -100], R: [-35, -60] }, legs: { R: [-70, -74] }, match: [{ check: 'footOut', side: 'R' }] },
    ],
  },
  {
    id: 'big_heart', name: 'Big Heart', emoji: '💗',
    hint: 'Obe ruky nad hlavu a spoj ich do veľkého srdca.',
    poses: [{
      arms: { L: [68, 166], R: [68, 166] },
      match: [
        { seg: 'LUA', tol: [28, 70] }, { seg: 'RUA', tol: [28, 70] },
        { seg: 'LFA', tol: [32, 80] }, { seg: 'RFA', tol: [32, 80] },
        { check: 'handsTogether', w: 1.5 }, { check: 'handsAboveHead', w: 0.8 },
      ],
    }],
  },
  {
    id: 'pose', name: 'Pose', emoji: '✨',
    hint: 'Finálna póza: jedna ruka hore, druhá v bok. Usmej sa!',
    mirrorOk: true,
    poses: [{
      arms: { L: [82, 86], R: HAND_ON_HIP },
      match: [
        { seg: 'LUA' }, { seg: 'LFA', tol: [30, 75] },
        { check: 'handOnHip', side: 'R', w: 1.2 }, { seg: 'RUA', w: 0.5, tol: [35, 80] },
      ],
    }],
  },
];

export const MOVE_BY_ID = {};
for (const m of MOVES) MOVE_BY_ID[m.id] = m;

// ---------- Pomôcky ----------

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const dist = (a, b) => Math.hypot(a.u - b.u, a.v - b.v);
const vis = (...pts) => Math.min(...pts.map((p) => (p ? p.vis : 0)));
const DEG = 180 / Math.PI;

function angleDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// segment: [začiatok, koniec, strana, očakávaná dĺžka, index v pose.arms/legs]
const SEGMENTS = {
  LUA: ['LS', 'LE', 'L', BODY.upperArm, 'arms', 0],
  LFA: ['LE', 'LW', 'L', BODY.forearm, 'arms', 1],
  RUA: ['RS', 'RE', 'R', BODY.upperArm, 'arms', 0],
  RFA: ['RE', 'RW', 'R', BODY.forearm, 'arms', 1],
  LTH: ['LH', 'LK', 'L', BODY.thigh, 'legs', 0],
  LSH: ['LK', 'LA', 'L', BODY.shin, 'legs', 1],
  RTH: ['RH', 'RK', 'R', BODY.thigh, 'legs', 0],
  RSH: ['RK', 'RA', 'R', BODY.shin, 'legs', 1],
};

/**
 * Uhol segmentu z tela (stupne, rovnaká definícia ako vo figure.js)
 * + istota 0…1. Keď ruka mieri do kamery, segment je skrátený
 * a uhol nespoľahlivý – vtedy istota klesne.
 */
export function segmentAngle(body, segId) {
  const [from, to, side, len] = SEGMENTS[segId];
  const a = body[from];
  const b = body[to];
  const sg = side === 'L' ? 1 : -1;
  const out = sg * (b.u - a.u);
  const up = -(b.v - a.v);
  const ratio = Math.hypot(out, up) / len;
  return {
    angle: Math.atan2(up, out) * DEG,
    conf: vis(a, b) * clamp01((ratio - 0.3) / 0.35),
  };
}

/** Náklon bokov voči ramenám v stupňoch (+ = boky k ľavej strane). */
export function hipLean(body) {
  const hu = (body.LH.u + body.RH.u) / 2;
  const hv = (body.LH.v + body.RH.v) / 2;
  return { angle: Math.atan2(hu, hv) * DEG, conf: vis(body.LH, body.RH) };
}

function aboveHead(body, wrist) {
  // plný bod, keď je zápästie aspoň ~0.3 šírky ramien nad nosom
  return clamp01((body.nose.v - body[wrist].v + 0.05) / 0.35);
}

/** Špeciálne kontroly: vracajú { s: skóre 0…1, c: istota 0…1 }. */
const CHECKS = {
  handsTogether(body) {
    const d = dist(body.LW, body.RW);
    return { s: 1 - clamp01((d - 0.5) / 0.6), c: vis(body.LW, body.RW) };
  },
  handsAboveHead(body) {
    return {
      s: Math.min(aboveHead(body, 'LW'), aboveHead(body, 'RW')),
      c: vis(body.LW, body.RW, body.nose),
    };
  },
  handAboveHead(body, { side }) {
    const w = side + 'W';
    return { s: aboveHead(body, w), c: vis(body[w], body.nose) };
  },
  handsBelowHead(body) {
    const below = (w) => clamp01((body[w].v - body.nose.v + 0.1) / 0.4);
    return { s: Math.min(below('LW'), below('RW')), c: vis(body.LW, body.RW, body.nose) };
  },
  handOnHip(body, { side }) {
    const d = dist(body[side + 'W'], body[side + 'H']);
    return { s: 1 - clamp01((d - 0.55) / 0.45), c: vis(body[side + 'W'], body[side + 'H']) };
  },
  lean(body, { dir }) {
    const l = hipLean(body);
    return { s: clamp01((l.angle * dir - 2) / 6), c: l.conf };
  },
  footOut(body, { side }) {
    const sg = side === 'L' ? 1 : -1;
    const a = body[side + 'A'];
    const h = body[side + 'H'];
    const out = sg * (a.u - h.u);
    return { s: clamp01((out - 0.08) / 0.27), c: vis(a, h) };
  },
};

/**
 * Ako veľmi telo zodpovedá póze. Vracia { score 0…1, coverage 0…1 }.
 * coverage = koľko z toho, čo sa má porovnať, kamera naozaj vidí
 * (napr. nohy mimo záberu → nízke coverage).
 */
export function scorePose(body, pose) {
  if (!body) return { score: 0, coverage: 0 };
  let sum = 0;
  let weight = 0;
  let planned = 0;
  let minKey = 1; // najhoršia hlavná časť
  const full = fullPose(pose); // chýbajúce končatiny = pokojová póza
  for (const m of pose.match) {
    const w = m.w === undefined ? 1 : m.w;
    planned += w;
    let s;
    let c;
    if (m.seg) {
      const [, , side, , group, idx] = SEGMENTS[m.seg];
      const target = full[group][side][idx];
      const res = segmentAngle(body, m.seg);
      const [tolIn, tolOut] = m.tol || DEFAULT_TOL;
      const d = angleDiff(res.angle, target);
      s = 1 - clamp01((d - tolIn) / (tolOut - tolIn));
      c = res.conf;
    } else {
      const res = CHECKS[m.check](body, m);
      s = res.s;
      c = res.c;
    }
    if (c < 0.25) continue; // nevidíme – nepočítame ani v dobrom, ani v zlom
    sum += w * c * s;
    weight += w * c;
    if (w >= 1) minKey = Math.min(minKey, s);
  }
  if (weight === 0) return { score: 0, coverage: 0 };
  return { score: (sum / weight) * (0.35 + 0.65 * minKey), coverage: Math.min(1, weight / planned) };
}

// ---------- Zrkadlenie (pohyb druhou rukou) ----------

const swapLR = (s) => s.replace(/^L/, '#').replace(/^R/, 'L').replace(/^#/, 'R');

export function mirrorPose(pose) {
  const out = Object.assign({}, pose);
  if (pose.arms) out.arms = { L: pose.arms.R, R: pose.arms.L };
  if (pose.legs) out.legs = { L: pose.legs.R, R: pose.legs.L };
  if (pose.lean) out.lean = -pose.lean;
  out.match = pose.match.map((m) => {
    const c = Object.assign({}, m);
    if (c.seg) c.seg = swapLR(c.seg);
    if (c.side) c.side = c.side === 'L' ? 'R' : 'L';
    if (c.dir) c.dir = -c.dir;
    return c;
  });
  return out;
}

/** Varianty pohybu: [normálny] alebo [normálny, zrkadlový]. */
export function moveVariants(move) {
  const variants = [move.poses];
  if (move.mirrorOk) variants.push(move.poses.map(mirrorPose));
  return variants;
}
