// =========================================================
// home.js – Domov: názov skupiny, fanúšikovia, hlavné menu,
// Kórejčina na deň
// =========================================================

import { getState, update, subscribe, addFans, todayKey } from '../store.js';
import { esc, formatNumber, toast } from '../ui/ui.js';
import { phraseOfDay, speakKorean, koreanSpeechSupport } from '../data/korean.js';
import { avatarSVG } from '../group/avatar.js';
import { lightstickHTML } from '../group/lightstick.js';

const LEARN_REWARD = 10; // fanúšikovia za naučenú frázu dňa (raz denne)

const TILES = [
  { route: 'group', cls: 'tile-group', emoji: '👯‍♀️', title: 'Moja skupina', sub: 'členovia, fandom, lightstick' },
  { route: 'dance', cls: 'tile-dance', emoji: '💃', title: 'Dance Practice', sub: 'tancuj pred kamerou' },
  { route: 'vocal', cls: 'tile-vocal', emoji: '🎤', title: 'Vocal Studio', sub: 'spievaj a nahrávaj' },
  { route: 'show', cls: 'tile-show', emoji: '🏆', title: 'Comeback Show', sub: 'veľké vystúpenie' },
];

export default {
  title: 'Domov',
  mount(el) {
    const phrase = phraseOfDay();
    koreanSpeechSupport(); // prvé volanie getVoices() spustí načítanie hlasov

    const draw = () => {
      const s = getState();
      const learnedToday = s.korean.lastLearnedDay === todayKey();
      el.innerHTML = `
        <section class="home-hero">
          <p class="kicker">✦ K-Star Studio ✦</p>
          <h1 class="neon-title">${esc(s.group.name)}</h1>
          <p class="fandom-line">Fandom: ${esc(s.group.fandomName)} <span aria-hidden="true">✦</span></p>
          ${s.group.members.length ? `
            <div class="hero-members">
              ${lightstickHTML(s.group.lightstick, { className: 'hero-ls' })}
              ${s.group.members.map((m) => avatarSVG(m.avatar, { className: 'hero-avatar', title: m.name })).join('')}
              ${lightstickHTML(s.group.lightstick, { className: 'hero-ls' })}
            </div>` : ''}
          <div class="fan-pill" title="Fanúšikovia">💜 ${formatNumber(s.fans)} fanúšikov</div>
        </section>

        <nav class="home-grid" aria-label="Hlavné menu">
          ${TILES.map((t) => `
            <button class="home-tile ${t.cls}" type="button" data-route="${t.route}">
              <span class="tile-emoji" aria-hidden="true">${t.emoji}</span>
              <span class="tile-title">${t.title}</span>
              <span class="tile-sub">${t.sub}</span>
            </button>`).join('')}
        </nav>

        <div class="home-bottom">
          <section class="card korean-card" aria-labelledby="ko-label">
            <span class="label" id="ko-label">🇰🇷 Kórejčina na deň</span>
            <span class="hangul" lang="ko">${esc(phrase.ko)}</span>
            <span class="roman">${esc(phrase.roman)}</span>
            <span class="meaning">= ${esc(phrase.sk)}</span>
            ${phrase.note ? `<span class="note">${esc(phrase.note)}</span>` : ''}
            <div class="actions">
              <button class="btn btn-teal btn-small" type="button" id="btn-speak">🔊 Vypočuť</button>
              <button class="btn btn-small ${learnedToday ? 'btn-ghost' : ''}" type="button" id="btn-learned" ${learnedToday ? 'disabled' : ''}>
                ${learnedToday ? '✅ Dnes naučené' : `✓ Naučila som sa to! +${LEARN_REWARD} 💜`}
              </button>
            </div>
            <span class="note" id="speech-note" hidden></span>
          </section>

          <section class="card extra-card">
            <h2 class="section-title">🎧 Beat Lab</h2>
            <p class="hint">Vyskúšaj k-popové beaty, nastav tempo alebo ťukaj do rytmu svojej obľúbenej piesne.</p>
            <button class="btn" type="button" data-route="beats">Otvoriť Beat Lab</button>
            <p class="hint">🔒 Všetko sa ukladá len v tomto zariadení.</p>
          </section>
        </div>`;

      el.querySelector('#btn-speak').addEventListener('click', onSpeak);
      el.querySelector('#btn-learned').addEventListener('click', onLearned);
    };

    function onSpeak() {
      const note = el.querySelector('#speech-note');
      const support = koreanSpeechSupport();
      const started = speakKorean(phrase.ko);
      note.hidden = true;
      if (!started) {
        note.textContent = '🙈 Tento prehliadač nevie čítať nahlas – výslovnosť: ' + phrase.roman;
      } else if (support === 'no') {
        note.textContent = '🙈 Toto zariadenie asi nemá kórejský hlas – výslovnosť si prečítaj: ' + phrase.roman;
      } else if (support === 'robotic') {
        note.textContent = '🤖 Tento počítač má len robotický kórejský hlas. Na tablete znie oveľa krajšie! Výslovnosť: ' + phrase.roman;
      } else {
        return;
      }
      note.hidden = false;
    }

    function onLearned() {
      update((s) => {
        s.korean.lastLearnedDay = todayKey();
        s.korean.learnedCount += 1;
      });
      addFans(LEARN_REWARD);
      toast(`잘했어! (jalhaesseo) +${LEARN_REWARD} 💜`);
    }

    draw();
    const unsubscribe = subscribe(draw);
    return () => {
      unsubscribe();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  },
};
