// =========================================================
// placeholder.js – obrazovka "Pripravujeme" pre ďalšie fázy
// =========================================================

import { esc } from '../ui/ui.js';

export function comingSoon({ title, emoji, text, phase }) {
  return {
    title,
    mount(el) {
      el.innerHTML = `
        <section class="soon">
          <div class="big-emoji" aria-hidden="true">${emoji}</div>
          <h2>${esc(title)}</h2>
          <p class="muted">${esc(text)}</p>
          <p class="muted">🛠️ Pripravujeme vo fáze ${phase}. Zatiaľ si môžeš vyskúšať Beat Lab!</p>
          <div class="row center">
            <button class="btn btn-teal" type="button" data-route="beats">🎧 Beat Lab</button>
            <button class="btn btn-ghost" type="button" data-route="home">🏠 Domov</button>
          </div>
        </section>`;
    },
  };
}
