// =========================================================
// store.js – ukladanie dát výlučne lokálne (localStorage)
// Nič sa neposiela von. Jeden JSON objekt pod jedným kľúčom.
// =========================================================

const STORAGE_KEY = 'kstar-studio';
const SCHEMA_VERSION = 1;

// Predvolený stav – pri novej verzii stačí doplniť polia sem,
// deepMerge ich doplní aj do starších uložených dát.
const DEFAULT_STATE = {
  version: SCHEMA_VERSION,
  fans: 0,
  group: {
    name: 'Moja skupina',
    fandomName: 'Stars',
    fandomColor: '#a66bff',
    // člen: { id, name, positions: ['leader', …], avatar: { hair, hairColor, skin, outfit, outfitColor, accessory } }
    members: [],
    lightstick: { shape: 'heart', color: '#ff6ec7', effect: 'pulse' },
    debuted: false,       // odmena za debut skupiny už bola udelená
  },
  settings: {
    bpm: 110,
    beatStyle: 'pop',
    volume: 0.8,
    mutedTracks: [],      // napr. ['synth']
  },
  korean: {
    lastLearnedDay: null, // deň (YYYY-MM-DD), kedy bola fráza dňa označená ako naučená
    learnedCount: 0,
  },
  dance: {
    privacyOk: false,     // už videla vysvetlenie o kamere
    skeleton: true,       // kresliť kostru cez video
    speed: 'normal',      // slow / normal / fast
    bpm: 110,
    best: 0,              // najlepšie skóre
    plays: 0,
    choreoId: 'default',  // ktorá choreografia sa tancuje
  },
  vocal: {
    privacyOk: false,     // už videla vysvetlenie o mikrofóne
    melodyId: 'stars',
    transpose: 0,         // -4 nižšie, 0, +4 vyššie (poltóny)
    guide: false,         // hrať melódiu aj počas spevu (so slúchadlami)
    best: {},             // najlepšia presnosť v % pre každú melódiu
  },
  show: {
    choreoId: 'default',  // choreografia na vystúpenie
    beatStyle: '',        // '' = ako v Beat Labe
    outfit: 'own',        // 'own' = vlastné outfity členov, inak id outfitu pre všetkých
    outfitColor: '#ff6ec7',
    count: 0,             // počet odohraných vystúpení
    best: 0,
  },
  // vlastné choreografie: { id, name, bars, moves: [id pohybu alebo null na každý takt], best }
  choreos: [],
  // photocard: { id, memberId, name, positions, avatar (kópia), theme, sticker, rarity, date, showNo }
  photocards: [],
  awards: [],             // { id, date }
};

// Kópia dát. structuredClone nie je v starších prehliadačoch (Chrome < 98),
// naše dáta sú čistý JSON, takže stačí JSON kópia.
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

let state = load();
const listeners = new Set();

/** Hlboké zlúčenie: hodnoty z `saved` prepíšu `defaults`, chýbajúce polia sa doplnia. */
function deepMerge(defaults, saved) {
  if (Array.isArray(defaults)) return Array.isArray(saved) ? saved : clone(defaults);
  if (defaults === null || typeof defaults !== 'object') return saved === undefined ? defaults : saved;
  const out = {};
  const src = saved && typeof saved === 'object' ? saved : {};
  for (const key of Object.keys(defaults)) out[key] = deepMerge(defaults[key], src[key]);
  // ponecháme aj polia, ktoré v defaults nie sú (napr. z novšej verzie)
  for (const key of Object.keys(src)) if (!(key in out)) out[key] = src[key];
  return out;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return clone(DEFAULT_STATE);
    const merged = deepMerge(DEFAULT_STATE, JSON.parse(raw));
    merged.version = SCHEMA_VERSION;
    return merged;
  } catch (err) {
    console.warn('Uložené dáta sa nepodarilo načítať, začíname odznova.', err);
    return clone(DEFAULT_STATE);
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    // napr. plné úložisko alebo súkromný režim Safari
    console.warn('Dáta sa nepodarilo uložiť.', err);
  }
}

/** Vráti aktuálny stav (len na čítanie – meniť cez update()). */
export function getState() {
  return state;
}

/**
 * Zmena stavu: funkcia dostane kópiu stavu a môže ju priamo upraviť.
 * Po zmene sa stav uloží a upovedomia sa odberatelia.
 */
export function update(mutator) {
  const draft = clone(state);
  mutator(draft);
  state = draft;
  save();
  for (const fn of listeners) fn(state);
}

/** Odber zmien. Vracia funkciu na zrušenie odberu. */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Pridá fanúšikov (môže byť aj 0). Vracia nový počet. */
export function addFans(amount) {
  update((s) => { s.fans = Math.max(0, Math.round(s.fans + amount)); });
  return state.fans;
}

/** Úplné vymazanie dát (pre rodiča / testovanie). */
export function resetAll() {
  state = clone(DEFAULT_STATE);
  save();
  for (const fn of listeners) fn(state);
}

/** Dnešný dátum ako YYYY-MM-DD v miestnom čase. */
export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
