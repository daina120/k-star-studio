// =========================================================
// korean.js – Kórejčina na deň
// Novú frázu pridáš tak, že na koniec poľa doplníš objekt:
//   { ko: 'hangul', roman: 'výslovnosť', sk: 'preklad', note: 'kedy sa používa (nepovinné)' }
// =========================================================

export const PHRASES = [
  { ko: '안녕하세요', roman: 'annyeonghaseyo', sk: 'Dobrý deň / Ahoj', note: 'Zdvorilý pozdrav – takto idoly pozdravia fanúšikov.' },
  { ko: '사랑해', roman: 'saranghae', sk: 'Ľúbim ťa', note: 'Pri tom sa často robí srdiečko z prstov 🫰' },
  { ko: '감사합니다', roman: 'gamsahamnida', sk: 'Ďakujem', note: 'Zdvorilé poďakovanie, napr. pri preberaní ceny.' },
  { ko: '고마워', roman: 'gomawo', sk: 'Vďaka!', note: 'Neformálne – kamarátke alebo kamarátovi.' },
  { ko: '화이팅!', roman: 'hwaiting', sk: 'Do toho! / Drž sa!', note: 'Povzbudenie pred vystúpením.' },
  { ko: '대박!', roman: 'daebak', sk: 'Paráda! / Super!', note: 'Keď je niečo úžasné.' },
  { ko: '괜찮아', roman: 'gwaenchana', sk: 'To je v poriadku', note: 'Keď niečo nevyjde – nevadí, skúsime znova!' },
  { ko: '보고 싶어', roman: 'bogo sipeo', sk: 'Chýbaš mi', note: '' },
  { ko: '귀여워', roman: 'gwiyeowo', sk: 'To je roztomilé!', note: '' },
  { ko: '멋있어', roman: 'meosisseo', sk: 'To je super! / Si úžasná!', note: 'Keď niekto niečo predvedie skvele.' },
  { ko: '친구', roman: 'chingu', sk: 'kamarát / kamarátka', note: '' },
  { ko: '노래', roman: 'norae', sk: 'pieseň', note: '' },
  { ko: '춤', roman: 'chum', sk: 'tanec', note: '' },
  { ko: '무대', roman: 'mudae', sk: 'pódium', note: 'Idoly hovoria, že „mudae“ je ich najobľúbenejšie miesto.' },
  { ko: '팬', roman: 'paen', sk: 'fanúšik', note: '' },
  { ko: '언니', roman: 'eonni', sk: 'staršia sestra', note: 'Takto dievča oslovuje staršiu kamarátku alebo sestru.' },
  { ko: '막내', roman: 'maknae', sk: 'najmladší člen', note: 'Maknae je najmladší člen skupiny.' },
  { ko: '응원해', roman: 'eungwonhae', sk: 'Fandím ti!', note: '' },
  { ko: '잘했어!', roman: 'jalhaesseo', sk: 'Dobre si to spravila!', note: 'Pochvala po tréningu.' },
  { ko: '맛있어요', roman: 'masisseoyo', sk: 'Je to chutné', note: '' },
  { ko: '네', roman: 'ne', sk: 'áno', note: '' },
  { ko: '아니요', roman: 'aniyo', sk: 'nie', note: '' },
  { ko: '잘 자', roman: 'jal ja', sk: 'Dobrú noc', note: 'Neformálne – kamarátke.' },
  { ko: '안녕', roman: 'annyeong', sk: 'Ahoj / Čau', note: 'Neformálne – funguje pri príchode aj odchode.' },
  { ko: '행복해', roman: 'haengbokhae', sk: 'Som šťastná', note: '' },
  { ko: '최고!', roman: 'choego', sk: 'Najlepšie! / Top!', note: '' },
  { ko: '하나, 둘, 셋!', roman: 'hana, dul, set', sk: 'Raz, dva, tri!', note: 'Odpočítavanie pred fotkou alebo pozdravom skupiny.' },
  { ko: '생일 축하해', roman: 'saengil chukahae', sk: 'Všetko najlepšie k narodeninám', note: '' },
  { ko: '별', roman: 'byeol', sk: 'hviezda', note: '' },
  { ko: '하트', roman: 'hateu', sk: 'srdiečko', note: '' },
  { ko: '반가워요', roman: 'bangawoyo', sk: 'Teší ma', note: '' },
  { ko: '미안해', roman: 'mianhae', sk: 'Prepáč', note: '' },
  { ko: '꿈', roman: 'kkum', sk: 'sen', note: '' },
  { ko: '같이 하자!', roman: 'gachi haja', sk: 'Poďme to spraviť spolu!', note: '' },
  { ko: '진짜?', roman: 'jinjja', sk: 'Naozaj?', note: '' },
  { ko: '음악', roman: 'eumak', sk: 'hudba', note: '' },
  { ko: '연습', roman: 'yeonseup', sk: 'tréning / cvičenie', note: 'Idoly trénujú v „practice room“ so zrkadlami.' },
  { ko: '우리', roman: 'uri', sk: 'my / naši', note: '' },
  { ko: '영원히', roman: 'yeongwonhi', sk: 'navždy', note: '' },
  { ko: '시작!', roman: 'sijak', sk: 'Štart! / Začíname!', note: '' },
];

/** Fráza pre daný deň – každý deň iná, všetkým rovnaká v ten istý deň. */
export function phraseOfDay(date = new Date()) {
  // počet dní od 1. 1. 1970 podľa miestneho dátumu (bez ohľadu na hodinu)
  const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  return PHRASES[dayNumber % PHRASES.length];
}

// ---------- Čítanie nahlas (speechSynthesis, ak je k dispozícii) ----------

// Kvalitné hlasy (iPad: Yuna/Sora, Android/Chrome: Google, Windows: Natural/Neural…)
const GOOD_VOICE = /yuna|sora|heami|google|natural|neural|premium|enhanced|siri|samsung/i;
// Robotické hlasy (Linux: eSpeak / eSpeak NG a jeho varianty)
const ROBOTIC_VOICE = /espeak|kaukovalta|mbrola/i;

function voiceScore(v) {
  if (GOOD_VOICE.test(v.name)) return 2;
  if (ROBOTIC_VOICE.test(v.name) || ROBOTIC_VOICE.test(v.voiceURI || '')) return 0;
  return 1;
}

/** Nájde najlepší kórejský hlas, ktorý zariadenie má. */
function findKoreanVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices()
    .filter((v) => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith('ko'));
  voices.sort((a, b) => voiceScore(b) - voiceScore(a));
  return voices[0] || null;
}

/**
 * Vráti, či vieme hovoriť po kórejsky:
 * 'yes' (dobrý hlas) | 'robotic' (len robotický hlas) | 'maybe' (hlasy sa načítavajú) | 'no'.
 */
export function koreanSpeechSupport() {
  if (!('speechSynthesis' in window)) return 'no';
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return 'maybe'; // hlasy sa ešte načítavajú
  const voice = findKoreanVoice();
  if (!voice) return 'no';
  return voiceScore(voice) === 0 ? 'robotic' : 'yes';
}

/**
 * Prečíta text po kórejsky. Vracia true, ak sa čítanie spustilo.
 * Hlasy sa v niektorých prehliadačoch načítajú až neskôr (udalosť voiceschanged).
 */
export function speakKorean(text) {
  if (!('speechSynthesis' in window)) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ko-KR';
  utter.rate = 0.8; // pomalšie, aby sa dalo zopakovať
  const voice = findKoreanVoice();
  if (voice) utter.voice = voice;
  synth.speak(utter);
  return true;
}
