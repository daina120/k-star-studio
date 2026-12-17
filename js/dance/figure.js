// =========================================================
// figure.js – panáčik (stick figure) z uhlov končatín
//
// Tá istá póza (uhly) sa používa na dve veci:
//  1. nakreslenie panáčika, ktorý pohyb predvádza,
//  2. porovnanie s pózou z kamery (moves.js).
//
// Súradnice "osoby": u = do strany (+ = ľavá strana tanečníčky),
// v = dole, jednotka = šírka ramien. Stred ramien je (0, 0).
//
// Uhol segmentu (rameno, predlaktie, stehno, lýtko) sa meria
// v stupňoch od vodorovnej čiary smerom VON od tela:
//   0 = vodorovne do strany, 90 = hore, -90 = dole pozdĺž tela,
//   180 = vodorovne cez telo na druhú stranu.
// =========================================================

export const BODY = {
  shoulderHalf: 0.5,
  upperArm: 0.75,
  forearm: 0.7,
  hipHalf: 0.32,
  torso: 1.6,
  thigh: 0.95,
  shin: 0.9,
  noseY: -0.72,
  headR: 0.36,
};

/** Póza "v pokoji" – ruky voľne dole, nohy rovno. */
export const REST = {
  arms: { L: [-78, -86], R: [-78, -86] },
  legs: { L: [-88, -90], R: [-88, -90] },
  lean: 0,
};

/** Doplní chýbajúce časti pózy pokojovou pózou. */
export function fullPose(pose = {}) {
  const arms = pose.arms || {};
  const legs = pose.legs || {};
  return {
    arms: { L: arms.L || REST.arms.L, R: arms.R || REST.arms.R },
    legs: { L: legs.L || REST.legs.L, R: legs.R || REST.legs.R },
    lean: pose.lean || 0,
  };
}

const RAD = Math.PI / 180;

/** Koniec segmentu: z bodu `from` pod uhlom `angle` (stupne) dĺžky `len` na strane side (L/R). */
function segEnd(from, angle, len, side) {
  const sg = side === 'L' ? 1 : -1;
  return {
    u: from.u + sg * Math.cos(angle * RAD) * len,
    v: from.v - Math.sin(angle * RAD) * len,
    vis: 1,
  };
}

/**
 * Body tela pre danú pózu (rovnaké názvy ako z kamery v pose.js):
 * nose, LS/RS ramená, LE/RE lakte, LW/RW zápästia, LH/RH bedrá, LK/RK kolená, LA/RA členky.
 */
export function joints(poseIn) {
  const p = fullPose(poseIn);
  const pt = (u, v) => ({ u, v, vis: 1 });
  const LS = pt(BODY.shoulderHalf, 0);
  const RS = pt(-BODY.shoulderHalf, 0);
  // náklon: bedrá sa posunú do strany, ramená ostávajú
  const hipMid = { u: Math.sin(p.lean * RAD) * BODY.torso, v: Math.cos(p.lean * RAD) * BODY.torso };
  const LH = pt(hipMid.u + BODY.hipHalf, hipMid.v);
  const RH = pt(hipMid.u - BODY.hipHalf, hipMid.v);
  const LE = segEnd(LS, p.arms.L[0], BODY.upperArm, 'L');
  const LW = segEnd(LE, p.arms.L[1], BODY.forearm, 'L');
  const RE = segEnd(RS, p.arms.R[0], BODY.upperArm, 'R');
  const RW = segEnd(RE, p.arms.R[1], BODY.forearm, 'R');
  const LK = segEnd(LH, p.legs.L[0], BODY.thigh, 'L');
  const LA = segEnd(LK, p.legs.L[1], BODY.shin, 'L');
  const RK = segEnd(RH, p.legs.R[0], BODY.thigh, 'R');
  const RA = segEnd(RK, p.legs.R[1], BODY.shin, 'R');
  return { nose: pt(0, BODY.noseY), LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA };
}

// ---------- Plynulý prechod medzi pózami ----------

function lerpAngle(a, b, t) {
  let d = ((b - a + 540) % 360) - 180; // najkratšou cestou
  return a + d * t;
}

/** Medzipóza medzi a a b (t = 0…1). */
export function mixPoses(a, b, t) {
  const pa = fullPose(a);
  const pb = fullPose(b);
  const pair = (x, y) => [lerpAngle(x[0], y[0], t), lerpAngle(x[1], y[1], t)];
  return {
    arms: { L: pair(pa.arms.L, pb.arms.L), R: pair(pa.arms.R, pb.arms.R) },
    legs: { L: pair(pa.legs.L, pb.legs.L), R: pair(pa.legs.R, pb.legs.R) },
    lean: pa.lean + (pb.lean - pa.lean) * t,
  };
}

// ---------- Kreslenie (SVG) ----------

const SCALE = 50;
// Panáčik je kreslený ako v zrkadle: ľavá ruka tanečníčky je na obrazovke vľavo.
const sx = (p) => (-p.u * SCALE).toFixed(1);
const sy = (p) => (p.v * SCALE).toFixed(1);

const LIMBS = [
  ['LS', 'LE'], ['LE', 'LW'], ['RS', 'RE'], ['RE', 'RW'],
  ['LH', 'LK'], ['LK', 'LA'], ['RH', 'RK'], ['RK', 'RA'],
  ['LS', 'RS'], ['LH', 'RH'],
];

function figureMarkup(j) {
  const mid = (a, b) => ({ u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 });
  const sMid = mid(j.LS, j.RS);
  const hMid = mid(j.LH, j.RH);
  const lines = LIMBS.map(([a, b]) =>
    `<line x1="${sx(j[a])}" y1="${sy(j[a])}" x2="${sx(j[b])}" y2="${sy(j[b])}"/>`).join('');
  return `
    <line x1="${sx(sMid)}" y1="${sy(sMid)}" x2="${sx(hMid)}" y2="${sy(hMid)}"/>
    ${lines}
    <circle class="fig-head" cx="0" cy="${(BODY.noseY * SCALE).toFixed(1)}" r="${BODY.headR * SCALE}"/>
    <circle class="fig-hand" cx="${sx(j.LW)}" cy="${sy(j.LW)}" r="7"/>
    <circle class="fig-hand" cx="${sx(j.RW)}" cy="${sy(j.RW)}" r="7"/>`;
}

const VIEWBOX = '-120 -125 240 300';

/** Statický panáčik ako text (karty pohybov). */
export function figureSVG(pose, { className = 'figure' } = {}) {
  return `<svg class="${className}" viewBox="${VIEWBOX}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g class="fig">${figureMarkup(joints(pose))}</g></svg>`;
}

/** Živý panáčik: vloží SVG do `host` a vráti funkciu na zmenu pózy. */
export function createFigure(host, { className = 'figure' } = {}) {
  host.innerHTML = figureSVG(REST, { className });
  const g = host.querySelector('.fig');
  return {
    set(pose) { g.innerHTML = figureMarkup(joints(pose)); },
  };
}
