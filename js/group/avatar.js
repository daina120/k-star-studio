// =========================================================
// avatar.js – kreslenie avatarov členov skupiny (SVG)
//
// Avatar je poskladaný z jednoduchých tvarov vo vrstvách:
//   zadné vlasy → telo s outfitom → krk → hlava → tvár → predné vlasy → doplnok
// Súradnice sú vo viewBoxe 200 × 240, hlava má stred v (100, 95).
// Žiadne gradienty ani id, takže na stránke môže byť veľa avatarov naraz.
// =========================================================

// ---------- Možnosti (poradie = poradie v tvorcovi) ----------

export const HAIR_STYLES = [
  { id: 'long', label: 'Dlhé' },
  { id: 'bob', label: 'Mikádo' },
  { id: 'ponytail', label: 'Cop' },
  { id: 'twintails', label: 'Dva copy' },
  { id: 'buns', label: 'Uzlíky' },
  { id: 'short', label: 'Krátke' },
];

export const HAIR_COLORS = [
  '#2b2233', '#6b4226', '#b9773d', '#f3d27a', '#ff8fcf',
  '#b79cff', '#7fe8d8', '#6aa8ff', '#e8545a', '#dcdcec',
];

export const SKIN_TONES = ['#ffe3d1', '#f6c9a8', '#e3ab84', '#c68863', '#9c6544', '#6e4530'];

export const OUTFITS = [
  { id: 'jacket', label: 'Pódiové sako' },
  { id: 'hoodie', label: 'Mikina' },
  { id: 'sailor', label: 'Uniforma' },
  { id: 'sporty', label: 'Športové' },
  { id: 'sequin', label: 'Trblietky' },
  { id: 'suit', label: 'Košeľa' },
];

export const OUTFIT_COLORS = [
  '#ff6ec7', '#a66bff', '#3ff3e0', '#ffe066', '#ff9f5a',
  '#6aa8ff', '#ffffff', '#2b2233', '#e8545a', '#7be08a',
];

export const ACCESSORIES = [
  { id: 'none', label: 'Nič' },
  { id: 'headset', label: 'Mikrofón' },
  { id: 'bow', label: 'Mašľa' },
  { id: 'starclips', label: 'Sponky' },
  { id: 'tiara', label: 'Korunka' },
  { id: 'glasses', label: 'Okuliare' },
  { id: 'cap', label: 'Šiltovka' },
  { id: 'headphones', label: 'Slúchadlá' },
];

export const DEFAULT_AVATAR = {
  hair: 'long',
  hairColor: '#2b2233',
  skin: '#f6c9a8',
  outfit: 'jacket',
  outfitColor: '#ff6ec7',
  accessory: 'headset',
};

/** Náhodný avatar (pre tlačidlo 🎲). */
export function randomAvatar() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  return {
    hair: pick(HAIR_STYLES).id,
    hairColor: pick(HAIR_COLORS),
    skin: pick(SKIN_TONES),
    outfit: pick(OUTFITS).id,
    outfitColor: pick(OUTFIT_COLORS),
    accessory: pick(ACCESSORIES).id,
  };
}

// ---------- Farebné pomôcky ----------

/** Zosvetlí (amount > 0) alebo stmaví (amount < 0) farbu v hex tvare. */
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => {
    const out = amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
    return Math.max(0, Math.min(255, Math.round(out)));
  };
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/** Je farba svetlá? (na voľbu kontrastných detailov) */
function isLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

// ---------- Vlasy ----------

// "Čiapka" vlasov za hlavou, ktorú majú všetky účesy
const HAIR_CAP = 'M50 92 Q48 30 100 30 Q152 30 150 92 L150 112 Q100 100 50 112 Z';

function hairBack(style, color) {
  const dark = shade(color, -0.18);
  switch (style) {
    case 'long':
      return `<path fill="${color}" d="M48 90 Q46 28 100 28 Q154 28 152 90 L160 206 Q130 218 100 214 Q70 218 40 206 Z"/>
              <path fill="${dark}" d="M70 150 L66 208 Q84 214 100 213 L100 150 Z" opacity="0.35"/>`;
    case 'bob':
      return `<path fill="${color}" d="M46 92 Q44 28 100 28 Q156 28 154 92 L158 150 Q130 162 100 158 Q70 162 42 150 Z"/>`;
    case 'ponytail':
      return `<path fill="${color}" d="M136 46 Q192 54 180 150 Q176 178 162 192 Q168 128 134 82 Z"/>
              <path fill="${color}" d="${HAIR_CAP}"/>`;
    case 'twintails':
      return `<path fill="${color}" d="M60 72 Q16 92 26 172 Q30 194 44 202 Q40 140 66 102 Z"/>
              <path fill="${color}" d="M140 72 Q184 92 174 172 Q170 194 156 202 Q160 140 134 102 Z"/>
              <path fill="${color}" d="${HAIR_CAP}"/>`;
    case 'buns':
      return `<circle fill="${color}" cx="60" cy="40" r="22"/>
              <circle fill="${color}" cx="140" cy="40" r="22"/>
              <path fill="${dark}" d="M48 36 Q60 26 72 36" stroke="${dark}" stroke-width="3" fill-opacity="0"/>
              <path fill="${dark}" d="M128 36 Q140 26 152 36" stroke="${dark}" stroke-width="3" fill-opacity="0"/>
              <path fill="${color}" d="${HAIR_CAP}"/>`;
    case 'short':
    default:
      return `<path fill="${color}" d="M50 96 Q46 30 100 30 Q154 30 150 96 L148 116 Q100 106 52 116 Z"/>`;
  }
}

function hairFront(style, color) {
  const shine = shade(color, 0.35);
  // ofina – rovná alebo bočná (pri krátkych vlasoch)
  const bangs = style === 'short'
    ? 'M52 98 Q46 36 100 34 Q154 36 148 98 Q144 66 122 58 Q92 76 60 72 Q54 82 52 98 Z'
    : 'M52 94 Q48 38 100 36 Q152 38 148 94 Q142 70 130 64 Q120 78 100 74 Q80 78 70 64 Q58 70 52 94 Z';
  let extra = '';
  if (style === 'ponytail') {
    extra = `<circle cx="138" cy="50" r="7" fill="#ff6ec7"/>`;
  } else if (style === 'twintails') {
    extra = `<circle cx="60" cy="76" r="7" fill="#ff6ec7"/><circle cx="140" cy="76" r="7" fill="#ff6ec7"/>`;
  } else if (style === 'long' || style === 'bob') {
    // pramene okolo tváre
    extra = `<path fill="${color}" d="M52 90 Q46 120 52 146 Q58 128 62 96 Z"/>
             <path fill="${color}" d="M148 90 Q154 120 148 146 Q142 128 138 96 Z"/>`;
  }
  return `<path fill="${color}" d="${bangs}"/>
          <path fill="none" stroke="${shine}" stroke-width="4" stroke-linecap="round" opacity="0.7" d="M70 50 Q84 42 98 42"/>
          ${extra}`;
}

// ---------- Outfit ----------

const BODY = 'M38 240 Q40 176 70 160 Q100 170 130 160 Q160 176 162 240 Z';

function outfit(style, color, skin) {
  const dark = shade(color, -0.25);
  const light = shade(color, 0.35);
  const detail = isLight(color) ? '#5a3f8a' : '#ffffff';
  const base = `<path fill="${color}" d="${BODY}"/>`;
  switch (style) {
    case 'hoodie':
      return `${base}
        <path fill="${dark}" d="M66 160 Q100 192 134 160 Q128 178 100 184 Q72 178 66 160 Z"/>
        <path stroke="${detail}" stroke-width="3" stroke-linecap="round" d="M90 180 L88 204 M110 180 L112 204"/>
        <rect x="74" y="212" width="52" height="22" rx="8" fill="${dark}" opacity="0.6"/>`;
    case 'sailor':
      return `${base}
        <path fill="#ffffff" d="M66 160 L100 196 L134 160 Q150 168 150 182 L100 214 L50 182 Q50 168 66 160 Z"/>
        <path fill="${color}" d="M74 164 L100 192 L126 164 Z"/>
        <path stroke="${dark}" stroke-width="3" fill="none" d="M56 180 L100 208 L144 180"/>
        <path fill="#ff6ec7" d="M100 198 L84 190 L84 210 Z M100 198 L116 190 L116 210 Z"/>
        <circle cx="100" cy="199" r="5" fill="#ff3fa8"/>`;
    case 'sporty':
      return `${base}
        <path fill="${skin}" d="M84 160 Q100 172 116 160 L112 166 Q100 174 88 166 Z"/>
        <path stroke="${detail}" stroke-width="6" d="M48 200 L152 200"/>
        <path stroke="${light}" stroke-width="4" d="M44 214 L156 214"/>
        <text x="100" y="236" text-anchor="middle" font-size="22" font-weight="900" fill="${detail}" font-family="Arial, sans-serif">7</text>`;
    case 'sequin': {
      // trblietky: pevné "náhodné" rozmiestnenie, aby sa avatar nemenil pri prekreslení
      const dots = [[62, 190], [80, 176], [96, 200], [118, 184], [138, 196], [70, 216], [104, 226], [130, 220], [150, 212], [52, 226], [88, 214], [120, 206]];
      return `${base}
        ${dots.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 === 0 ? 4 : 2.5}" fill="${i % 2 ? '#ffffff' : light}" opacity="0.9"/>`).join('')}
        <path fill="${skin}" d="M80 160 Q100 180 120 160 L116 164 Q100 176 84 164 Z"/>`;
    }
    case 'suit':
      return `${base}
        <path fill="#ffffff" d="M80 162 L100 186 L120 162 L114 240 L86 240 Z"/>
        <path fill="${dark}" d="M96 186 L104 186 L108 224 L100 232 L92 224 Z"/>
        <path fill="${light}" d="M70 160 L100 190 L80 240 L60 240 Z" opacity="0.5"/>`;
    case 'jacket':
    default:
      return `${base}
        <path fill="#ffffff" d="M86 164 L100 184 L114 164 L112 240 L88 240 Z" opacity="0.9"/>
        <path fill="${dark}" d="M70 160 L100 196 L90 240 L56 240 Q54 190 70 160 Z"/>
        <path fill="${dark}" d="M130 160 L100 196 L110 240 L144 240 Q146 190 130 160 Z"/>
        <circle cx="100" cy="208" r="3.5" fill="#ffe066"/>
        <circle cx="100" cy="224" r="3.5" fill="#ffe066"/>
        <path fill="#ffe066" d="M62 182 l3 7 7 1 -5 5 1 7 -6 -4 -6 4 1 -7 -5 -5 7 -1z"/>`;
  }
}

// ---------- Doplnky ----------

function accessory(id) {
  switch (id) {
    case 'headset':
      return `<path fill="none" stroke="#3a2d55" stroke-width="5" stroke-linecap="round" d="M52 98 Q46 128 64 132 L84 128"/>
              <rect x="44" y="88" width="14" height="22" rx="6" fill="#3a2d55"/>
              <circle cx="86" cy="128" r="5" fill="#ff6ec7"/>`;
    case 'bow':
      return `<g transform="translate(134 44) rotate(18)">
                <path fill="#ff6ec7" d="M0 0 L-22 -14 Q-28 0 -22 14 Z M0 0 L22 -14 Q28 0 22 14 Z"/>
                <circle r="6" fill="#ff3fa8"/>
              </g>`;
    case 'starclips':
      return `<path fill="#ffe066" stroke="#e0b400" stroke-width="1.5" d="M128 56 l4 9 10 1 -7 7 2 10 -9 -5 -9 5 2 -10 -7 -7 10 -1z"/>
              <path fill="#3ff3e0" stroke="#1fb3a3" stroke-width="1.5" d="M142 74 l3 6 6 1 -4 4 1 6 -6 -3 -6 3 1 -6 -4 -4 6 -1z"/>`;
    case 'tiara':
      return `<path fill="#ffe066" stroke="#e0b400" stroke-width="2" d="M70 46 L76 28 L88 40 L100 20 L112 40 L124 28 L130 46 Q100 38 70 46 Z"/>
              <circle cx="100" cy="30" r="4" fill="#ff6ec7"/>
              <circle cx="78" cy="34" r="3" fill="#3ff3e0"/>
              <circle cx="122" cy="34" r="3" fill="#3ff3e0"/>`;
    case 'glasses':
      return `<g fill="rgba(255,255,255,0.25)" stroke="#3a2d55" stroke-width="3.5">
                <circle cx="80" cy="102" r="14"/>
                <circle cx="120" cy="102" r="14"/>
              </g>
              <path stroke="#3a2d55" stroke-width="3.5" d="M94 101 Q100 96 106 101"/>`;
    case 'cap':
      return `<path fill="#6aa8ff" d="M50 64 Q52 22 100 22 Q148 22 150 64 Q100 52 50 64 Z"/>
              <path fill="#4b86d9" d="M50 64 Q100 52 150 64 Q176 68 178 76 Q140 66 100 66 Q70 66 50 70 Z"/>
              <circle cx="100" cy="24" r="4" fill="#4b86d9"/>
              <path fill="#ffffff" d="M100 34 l3 7 7 1 -5 5 1 7 -6 -4 -6 4 1 -7 -5 -5 7 -1z"/>`;
    case 'headphones':
      return `<path fill="none" stroke="#a66bff" stroke-width="8" stroke-linecap="round" d="M50 96 Q46 22 100 22 Q154 22 150 96"/>
              <rect x="38" y="84" width="20" height="34" rx="9" fill="#ff6ec7"/>
              <rect x="142" y="84" width="20" height="34" rx="9" fill="#ff6ec7"/>`;
    default:
      return '';
  }
}

// ---------- Tvár ----------

function face(skin) {
  const blush = shade('#ff6ec7', 0.4);
  const line = shade(skin, -0.55);
  return `
    <path fill="none" stroke="${line}" stroke-width="3" stroke-linecap="round" d="M70 86 Q78 81 88 85 M112 85 Q122 81 130 86"/>
    <ellipse cx="80" cy="102" rx="7.5" ry="9.5" fill="#2a1840"/>
    <ellipse cx="120" cy="102" rx="7.5" ry="9.5" fill="#2a1840"/>
    <circle cx="77.5" cy="98.5" r="3" fill="#ffffff"/>
    <circle cx="117.5" cy="98.5" r="3" fill="#ffffff"/>
    <circle cx="82.5" cy="106" r="1.4" fill="#ffffff"/>
    <circle cx="122.5" cy="106" r="1.4" fill="#ffffff"/>
    <ellipse cx="68" cy="120" rx="9" ry="5" fill="${blush}" opacity="0.6"/>
    <ellipse cx="132" cy="120" rx="9" ry="5" fill="${blush}" opacity="0.6"/>
    <path fill="#ff7aa8" stroke="${line}" stroke-width="2.5" stroke-linejoin="round" d="M90 122 Q100 134 110 122 Q100 126 90 122 Z"/>`;
}

// ---------- Celý avatar ----------

/**
 * Vráti SVG avatara ako text.
 * @param {object} avatar  nastavenia (pozri DEFAULT_AVATAR)
 * @param {object} opts    { className, title }
 */
export function avatarSVG(avatar, { className = 'avatar', title = '' } = {}) {
  const a = Object.assign({}, DEFAULT_AVATAR, avatar);
  const titleTag = title ? `<title>${title.replace(/[<>&]/g, '')}</title>` : '';
  return `<svg class="${className}" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg" role="img">
    ${titleTag}
    ${hairBack(a.hair, a.hairColor)}
    ${outfit(a.outfit, a.outfitColor, a.skin)}
    <rect x="88" y="136" width="24" height="30" rx="10" fill="${shade(a.skin, -0.08)}"/>
    <ellipse cx="52" cy="104" rx="7" ry="10" fill="${a.skin}"/>
    <ellipse cx="148" cy="104" rx="7" ry="10" fill="${a.skin}"/>
    <ellipse cx="100" cy="96" rx="48" ry="52" fill="${a.skin}"/>
    ${face(a.skin)}
    ${hairFront(a.hair, a.hairColor)}
    ${accessory(a.accessory)}
  </svg>`;
}
