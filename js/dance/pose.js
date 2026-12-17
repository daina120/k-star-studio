// =========================================================
// pose.js – kamera + MediaPipe PoseLandmarker (lokálne z vendor/)
//
// Obraz z kamery sa spracúva iba tu v prehliadači. Nič sa neposiela
// na server ani neukladá. Knižnica sa načíta až keď ju treba
// (dynamický import), aby ostatné obrazovky ostali rýchle a appka
// fungovala aj v prehliadači, ktorý MediaPipe nezvládne.
// =========================================================

const VENDOR = new URL('../../vendor/mediapipe/', import.meta.url).href;

// Indexy bodov v modeli MediaPipe Pose (33 bodov)
const LANDMARKS = {
  nose: 0,
  LS: 11, RS: 12, LE: 13, RE: 14, LW: 15, RW: 16,
  LH: 23, RH: 24, LK: 25, RK: 26, LA: 27, RA: 28,
};

// Čiary kostry na kreslenie cez video
const SKELETON = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28],
];

/**
 * Zvládne tento prehliadač kameru a MediaPipe?
 * Vracia { ok, reason } – reason je vysvetlenie po slovensky.
 */
export function poseSupport() {
  if (!window.isSecureContext) {
    return { ok: false, reason: 'Kamera funguje len cez https:// (napr. GitHub Pages) alebo na localhost.' };
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { ok: false, reason: 'Tento prehliadač nevie zapnúť kameru.' };
  }
  if (typeof WebAssembly !== 'object') {
    return { ok: false, reason: 'Prehliadač nepozná WebAssembly, ktoré potrebuje tanečný model.' };
  }
  try {
    // MediaPipe používa novšiu syntax (??=, ||=, #súkromné polia) – Chrome 85+, Safari 14.1+
    // eslint-disable-next-line no-new-func
    new Function('let a = null; a ??= 1; a ||= 2; class B { #x = 1; get x() { return this.#x; } } return new B().x;');
  } catch (err) {
    return { ok: false, reason: 'Prehliadač je na tanečný model príliš starý. Aktualizuj Chrome (stačí verzia 85 alebo novšia).' };
  }
  return { ok: true, reason: '' };
}

// ---------- Kamera ----------

/** Zapne prednú kameru do <video>. Vracia MediaStream (na neskoršie vypnutie). */
export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
  });
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  await new Promise((resolve) => {
    if (video.readyState >= 1) resolve(); else video.addEventListener('loadedmetadata', resolve, { once: true });
  });
  await video.play();
  return stream;
}

export function stopCamera(stream, video) {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}

/** Zrozumiteľná správa pre chybu kamery. */
export function cameraErrorMessage(err) {
  const name = err && err.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Kamera nie je povolená. Ťukni na ikonku zámku pri adrese stránky a povoľ kameru, potom to skús znova.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Nenašla som žiadnu kameru.';
  if (name === 'NotReadableError') return 'Kameru práve používa iná appka. Zavri ju a skús znova.';
  return 'Kameru sa nepodarilo zapnúť' + (err && err.message ? ` (${err.message})` : '') + '.';
}

// ---------- Model ----------

let landmarkerPromise = null;

/** Načíta PoseLandmarker (raz – ďalšie volania vrátia ten istý). */
export function loadPoseModel() {
  if (!landmarkerPromise) {
    landmarkerPromise = createLandmarker().catch((err) => {
      landmarkerPromise = null; // nabudúce skúsime znova
      throw err;
    });
  }
  return landmarkerPromise;
}

async function createLandmarker() {
  const vision = await import('../../vendor/mediapipe/vision_bundle.mjs');
  // vyberie verziu s SIMD alebo bez (staršie zariadenia) podľa prehliadača
  const fileset = await vision.FilesetResolver.forVisionTasks(VENDOR + 'wasm');
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: VENDOR + 'pose_landmarker_lite.task', delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await vision.PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch (err) {
    console.warn('GPU pre MediaPipe nejde, skúšam CPU.', err);
    return vision.PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
}

// ---------- Sledovanie pózy ----------

/**
 * Z bodov MediaPipe (normalizované 0…1) vyrobí telo v súradniciach osoby
 * (rovnaké ako v figure.js): stred ramien = (0,0), jednotka = šírka ramien,
 * u + = ľavá strana tanečníčky, v + = dole. Tak sú pohyby nezávislé od
 * vzdialenosti od kamery a od veľkosti tela (dospelý aj dieťa).
 */
export function computeBody(lm, width, height) {
  if (!lm || lm.length < 29) return null;
  const px = (i) => {
    const p = lm[i];
    let vis = p.visibility === undefined ? 1 : p.visibility;
    // bod mimo obrazu je len odhad
    if (p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.02) vis *= 0.3;
    return { x: p.x * width, y: p.y * height, vis };
  };
  const ls = px(LANDMARKS.LS);
  const rs = px(LANDMARKS.RS);
  if (ls.vis < 0.4 || rs.vis < 0.4) return null;
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  if (sw < 10) return null;
  const mx = (ls.x + rs.x) / 2;
  const my = (ls.y + rs.y) / 2;
  const body = {};
  for (const name of Object.keys(LANDMARKS)) {
    const p = px(LANDMARKS[name]);
    // Kamera sa pozerá na tanečníčku, takže jej ľavá strana je v surovom obraze vpravo (+x).
    body[name] = { u: (p.x - mx) / sw, v: (p.y - my) / sw, vis: p.vis };
  }
  return body;
}

/** Sleduje pózu z videa. Volaj tick() v každom snímku (requestAnimationFrame). */
export class PoseTracker {
  constructor(video, landmarker) {
    this.video = video;
    this.landmarker = landmarker;
    this.lastVideoTime = -1;
    this.landmarks = null; // vyhladené body (normalizované)
    this.body = null;
    this.lastSeen = 0;     // kedy sme naposledy videli človeka (performance.now)
  }

  tick() {
    const v = this.video;
    if (v.readyState < 2 || v.currentTime === this.lastVideoTime) return false;
    this.lastVideoTime = v.currentTime;
    const now = performance.now();
    const result = this.landmarker.detectForVideo(v, now);
    const lm = result && result.landmarks && result.landmarks[0];
    if (!lm) {
      this.landmarks = null;
      this.body = null;
      return true;
    }
    // jemné vyhladenie, aby kostra netrasla (ale ani nezaostávala)
    const a = 0.65;
    if (this.landmarks && this.landmarks.length === lm.length) {
      this.landmarks = lm.map((p, i) => {
        const q = this.landmarks[i];
        return {
          x: a * p.x + (1 - a) * q.x,
          y: a * p.y + (1 - a) * q.y,
          visibility: p.visibility,
        };
      });
    } else {
      this.landmarks = lm.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility }));
    }
    this.body = computeBody(this.landmarks, v.videoWidth, v.videoHeight);
    if (this.body) this.lastSeen = now;
    return true;
  }
}

/** Nakreslí svietiacu kostru na canvas (rovnaká veľkosť ako video). */
export function drawSkeleton(canvas, landmarks, { color = '#3ff3e0', glow = '#ff6ec7' } = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!landmarks) return;
  const W = canvas.width;
  const H = canvas.height;
  const ok = (p) => p && (p.visibility === undefined || p.visibility > 0.45);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = glow;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(4, W / 90);
  ctx.beginPath();
  for (const [a, b] of SKELETON) {
    const p = landmarks[a];
    const q = landmarks[b];
    if (!ok(p) || !ok(q)) continue;
    ctx.moveTo(p.x * W, p.y * H);
    ctx.lineTo(q.x * W, q.y * H);
  }
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const i of [0, 15, 16]) {
    const p = landmarks[i];
    if (!ok(p)) continue;
    ctx.beginPath();
    ctx.arc(p.x * W, p.y * H, i === 0 ? W / 70 : W / 55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
}
