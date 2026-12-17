// =========================================================
// camera.js – spoločné zapnutie kamery pre Dance Practice aj Comeback Show:
// vysvetlenie súkromia (raz), načítanie modelu, priateľská chyba.
//
// cam = { stream, video, tracker, fake } – zdieľaný stav kamery obrazovky.
// ?fakepose v adrese: bez kamery, "telo" sa vyrobí z panáčika (testovanie).
// =========================================================

import { getState, update } from '../store.js';
import { esc } from '../ui/ui.js';
import { joints } from './figure.js';
import {
  startCamera, stopCamera, cameraErrorMessage, loadPoseModel, PoseTracker,
} from './pose.js';

export const FAKE_POSE = new URLSearchParams(location.search).has('fakepose');

export function newCam() {
  return { stream: null, video: null, tracker: null, fake: null };
}

export function releaseCam(cam) {
  stopCamera(cam.stream, cam.video);
  cam.stream = null;
  cam.tracker = null;
  cam.video = null;
  cam.fake = null;
}

export function camReady(cam) {
  return !!(cam.tracker || cam.fake);
}

/** Aktuálne telo: z kamery, alebo pri ?fakepose z pózy panáčika. */
export function readCamBody(cam, fakePose) {
  if (cam.tracker) {
    cam.tracker.tick();
    return cam.tracker.body;
  }
  if (cam.fake && fakePose) return noisy(joints(fakePose));
  return null;
}

/**
 * Zapne kameru a model; pred prvým zapnutím ukáže vysvetlenie o súkromí.
 * @param {HTMLElement} el – kam kresliť obrazovky súkromia / načítania / chyby
 * @param {object} cam – zdieľaný stav kamery (newCam())
 * @param {object} o – { isClosed(), onReady(), onTap(), onBack(), leaveText }
 */
export function cameraFlow(el, cam, o) {
  const leave = o.leaveText || 'Keď odídeš z tanečnej sály, kamera sa sama vypne.';
  if (camReady(cam)) { o.onReady(); return; }
  if (getState().dance.privacyOk) { openCamera(el, cam, o); return; }
  el.innerHTML = `
    <section class="card privacy-card">
      <div class="big-emoji" aria-hidden="true">📷🔒</div>
      <h2>Kamera je len pre teba</h2>
      <ul class="privacy-list">
        <li>👀 Kamera ťa vidí <b>len tu v appke</b>, aby spoznala tvoje pohyby.</li>
        <li>🏠 Obraz sa <b>nikam neposiela</b> a nikde sa neukladá.</li>
        <li>📴 ${esc(leave)}</li>
      </ul>
      <p class="muted">Prehliadač sa ťa teraz opýta, či môže zapnúť kameru. Ťukni na <b>Povoliť</b>.</p>
      <div class="row center">
        <button class="btn" type="button" id="privacy-ok">Rozumiem, zapnúť kameru 📷</button>
        <button class="btn btn-ghost" type="button" id="privacy-no">Radšej bez kamery 👆</button>
      </div>
    </section>`;
  el.querySelector('#privacy-ok').addEventListener('click', () => {
    update((st) => { st.dance.privacyOk = true; });
    openCamera(el, cam, o);
  });
  el.querySelector('#privacy-no').addEventListener('click', o.onTap);
}

async function openCamera(el, cam, o) {
  el.innerHTML = `
    <section class="card loading-card">
      <div class="spinner" aria-hidden="true"></div>
      <p id="load-text">Zapínam kameru…</p>
      <p class="hint">Prvýkrát sa sťahuje tanečný model (asi 15 MB), môže to chvíľu trvať.</p>
    </section>`;
  const video = document.createElement('video');
  video.className = 'cam';
  try {
    if (FAKE_POSE) {
      cam.fake = true;
    } else {
      cam.stream = await startCamera(video);
      if (o.isClosed()) { stopCamera(cam.stream, video); cam.stream = null; return; }
      cam.video = video;
      const t = el.querySelector('#load-text');
      if (t) t.textContent = 'Načítavam tanečný model… 💃';
      const landmarker = await loadPoseModel();
      if (o.isClosed()) return;
      cam.tracker = new PoseTracker(video, landmarker);
    }
    o.onReady();
  } catch (err) {
    console.error(err);
    if (o.isClosed()) return;
    const isCamera = !cam.stream && !FAKE_POSE;
    releaseCam(cam);
    showProblem(el, o, isCamera ? cameraErrorMessage(err)
      : 'Tanečný model sa nepodarilo spustiť na tomto zariadení' + (err && err.message ? ` (${err.message})` : '') + '.');
  }
}

function showProblem(el, o, message) {
  el.innerHTML = `
    <section class="card privacy-card">
      <div class="big-emoji" aria-hidden="true">🙈</div>
      <h2>Kamera sa nezapla</h2>
      <p>${esc(message)}</p>
      <p class="muted">Nevadí, môžeš tancovať s panáčikom a ťukať do rytmu!</p>
      <div class="row center">
        <button class="btn btn-teal" type="button" id="p-tap">👆 Tancovať bez kamery</button>
        <button class="btn btn-ghost" type="button" id="p-back">← Späť</button>
      </div>
    </section>`;
  el.querySelector('#p-tap').addEventListener('click', o.onTap);
  el.querySelector('#p-back').addEventListener('click', o.onBack);
}

/** Pri ?fakepose pridá malý šum, aby sa testovanie podobalo skutočnej kamere. */
function noisy(body) {
  const out = {};
  for (const k of Object.keys(body)) {
    const p = body[k];
    out[k] = { u: p.u + (Math.random() - 0.5) * 0.08, v: p.v + (Math.random() - 0.5) * 0.08, vis: 0.95 };
  }
  return out;
}
