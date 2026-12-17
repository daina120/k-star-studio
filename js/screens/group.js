// =========================================================
// group.js – Moja skupina: členovia a ich avatary, fandom, lightstick
// Každá zmena sa hneď ukladá (nič sa nestratí, ani keď appku zavrie).
// =========================================================

import { getState, update, addFans } from '../store.js';
import { esc, toast } from '../ui/ui.js';
import {
  avatarSVG, randomAvatar, DEFAULT_AVATAR,
  HAIR_STYLES, HAIR_COLORS, SKIN_TONES, OUTFITS, OUTFIT_COLORS, ACCESSORIES,
} from '../group/avatar.js';
import {
  lightstickHTML, LIGHTSTICK_SHAPES, LIGHTSTICK_EFFECTS, LIGHTSTICK_COLORS,
} from '../group/lightstick.js';

export const MAX_MEMBERS = 7;
const DEBUT_REWARD = 100;
const DEFAULT_GROUP_NAME = 'Moja skupina';

export const POSITIONS = [
  { id: 'leader', label: 'Leader', emoji: '👑', unique: true },
  { id: 'mainvocal', label: 'Main Vocal', emoji: '🎤' },
  { id: 'maindancer', label: 'Main Dancer', emoji: '💃' },
  { id: 'rapper', label: 'Rapper', emoji: '🎧' },
  { id: 'visual', label: 'Visual', emoji: '✨' },
  { id: 'maknae', label: 'Maknae', emoji: '🐣', unique: true },
];

const FANDOM_COLORS = ['#a66bff', '#ff6ec7', '#3ff3e0', '#ffe066', '#ff9f5a', '#6aa8ff', '#ff4d6d', '#7be08a'];

const TABS = [
  { id: 'members', label: '👯‍♀️ Členovia' },
  { id: 'fandom', label: '💜 Fandom' },
  { id: 'lightstick', label: '🪄 Lightstick' },
];

function newId() {
  return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function positionBadges(member) {
  return (member.positions || [])
    .map((id) => POSITIONS.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => `<span class="badge">${p.emoji} ${p.label}</span>`)
    .join('');
}

function displayName(member) {
  return member.name && member.name.trim() ? member.name.trim() : 'Bez mena';
}

export default {
  title: 'Moja skupina',
  mount(el) {
    const view = { tab: 'members', editing: null };

    el.innerHTML = `
      <div class="tabs" role="tablist" id="group-tabs">
        ${TABS.map((t) => `<button class="chip" type="button" role="tab" data-tab="${t.id}">${t.label}</button>`).join('')}
      </div>
      <div id="group-body"></div>`;

    const body = el.querySelector('#group-body');
    const tabs = el.querySelector('#group-tabs');

    tabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      view.tab = b.dataset.tab;
      view.editing = null;
      render();
    });

    // ---------- Spoločné ----------

    function render() {
      for (const b of tabs.querySelectorAll('[data-tab]')) {
        b.setAttribute('aria-pressed', String(b.dataset.tab === view.tab));
        b.setAttribute('aria-selected', String(b.dataset.tab === view.tab));
      }
      if (view.tab === 'members') {
        if (view.editing) renderEditor(); else renderMembers();
      } else if (view.tab === 'fandom') {
        renderFandom();
      } else {
        renderLightstick();
      }
    }

    function getMember(id) {
      return getState().group.members.find((m) => m.id === id);
    }

    function updateMember(id, fn) {
      update((s) => {
        const m = s.group.members.find((x) => x.id === id);
        if (m) fn(m, s);
      });
    }

    /** Debut: prvý člen + vlastný názov skupiny → odmena (raz). */
    function checkDebut() {
      const g = getState().group;
      if (g.debuted || g.members.length === 0 || g.name.trim() === DEFAULT_GROUP_NAME || !g.name.trim()) return;
      update((s) => { s.group.debuted = true; });
      addFans(DEBUT_REWARD);
      toast(`🎉 Debut! ${g.name} má prvých ${DEBUT_REWARD} fanúšikov 💜`, { duration: 3600 });
    }

    function swatches(field, colors, current) {
      return colors.map((c) => `
        <button class="swatch" type="button" data-field="${field}" data-value="${c}"
          style="--c: ${c}" aria-label="Farba ${c}" aria-pressed="${c.toLowerCase() === String(current).toLowerCase()}"></button>`).join('');
    }

    // ---------- Zoznam členov ----------

    function renderMembers() {
      const { members } = getState().group;
      if (members.length === 0) {
        body.innerHTML = `
          <section class="card empty-group">
            <div class="empty-avatar">${avatarSVG(DEFAULT_AVATAR)}</div>
            <h2>Tvoja skupina zatiaľ nemá členov</h2>
            <p class="muted">Začni sebou! Vymysli si pódiové meno a navrhni svoj idol vzhľad. Skupina môže mať 1 až ${MAX_MEMBERS} členov.</p>
            <button class="btn" type="button" data-add>＋ Pridať prvého člena</button>
          </section>`;
      } else {
        body.innerHTML = `
          <section class="member-grid">
            ${members.map((m) => `
              <button class="member-card" type="button" data-edit="${m.id}">
                ${avatarSVG(m.avatar, { className: 'avatar' })}
                <span class="member-name">${esc(displayName(m))}</span>
                <span class="badges">${positionBadges(m)}</span>
              </button>`).join('')}
            ${members.length < MAX_MEMBERS ? `
              <button class="member-card add-card" type="button" data-add>
                <span class="plus" aria-hidden="true">＋</span>
                <span class="member-name">Pridať člena</span>
              </button>` : ''}
          </section>
          <p class="hint center-text">Ťukni na člena a uprav ho · ${members.length}/${MAX_MEMBERS} členov</p>`;
      }

      body.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
        view.editing = b.dataset.edit;
        render();
      }));
      const add = body.querySelector('[data-add]');
      if (add) add.addEventListener('click', addMember);
    }

    function addMember() {
      const { members } = getState().group;
      if (members.length >= MAX_MEMBERS) return;
      const id = newId();
      update((s) => {
        s.group.members.push({
          id,
          name: '',
          positions: members.length === 0 ? ['leader'] : [],
          avatar: members.length === 0 ? Object.assign({}, DEFAULT_AVATAR) : randomAvatar(),
        });
      });
      view.editing = id;
      render();
      // pri novom členovi rovno ponúkneme písanie mena
      const input = body.querySelector('#member-name');
      if (input) input.focus();
    }

    // ---------- Editor člena ----------

    function renderEditor() {
      const m = getMember(view.editing);
      if (!m) { view.editing = null; renderMembers(); return; }

      body.innerHTML = `
        <div class="editor">
          <section class="card editor-preview">
            <div class="avatar-stage" id="avatar-preview">${avatarSVG(m.avatar)}</div>
            <div class="preview-name" id="preview-name">${esc(displayName(m))}</div>
            <div class="badges" id="preview-badges">${positionBadges(m)}</div>
            <button class="btn btn-teal" type="button" id="btn-random">🎲 Náhodný vzhľad</button>
          </section>

          <section class="card stack editor-controls">
            <label class="field">
              <span class="field-label">Pódiové meno</span>
              <input class="text-input" id="member-name" type="text" maxlength="16" autocomplete="off"
                placeholder="napr. tvoje pódiové meno" value="${esc(m.name)}">
            </label>
            <div id="editor-options"></div>
            <div class="row">
              <button class="btn" type="button" id="btn-done">✅ Hotovo</button>
              <button class="btn btn-ghost" type="button" id="btn-delete">🗑 Odstrániť</button>
            </div>
          </section>
        </div>`;

      renderOptions();

      const nameInput = body.querySelector('#member-name');
      nameInput.addEventListener('input', () => {
        updateMember(m.id, (mm) => { mm.name = nameInput.value; });
        body.querySelector('#preview-name').textContent = displayName(getMember(m.id));
      });
      nameInput.addEventListener('change', checkDebut);
      nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameInput.blur(); });

      body.querySelector('#btn-random').addEventListener('click', () => {
        updateMember(m.id, (mm) => { mm.avatar = randomAvatar(); });
        refreshEditor();
      });

      body.querySelector('#btn-done').addEventListener('click', () => {
        checkDebut();
        const g = getState().group;
        if (!g.debuted && g.name.trim() === DEFAULT_GROUP_NAME) {
          toast('💡 Vymysli názov skupiny v záložke 💜 Fandom – a môžeš mať debut!', { duration: 4000 });
        }
        view.editing = null;
        render();
      });

      // odstránenie na dve ťuknutia (žiadne nechcené mazanie)
      const del = body.querySelector('#btn-delete');
      let armed = false;
      let armTimer = null;
      del.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          del.textContent = '❗ Naozaj odstrániť?';
          armTimer = setTimeout(() => { armed = false; del.textContent = '🗑 Odstrániť'; }, 3000);
          return;
        }
        clearTimeout(armTimer);
        const name = displayName(getMember(m.id));
        update((s) => { s.group.members = s.group.members.filter((x) => x.id !== m.id); });
        toast(`${name} sa lúči so skupinou. Annyeong! 👋`);
        view.editing = null;
        render();
      });

      body.querySelector('#editor-options').addEventListener('click', onOptionClick);
    }

    /** Ovládacie prvky vzhľadu – miniatúry ukazujú, ako by člen vyzeral. */
    function renderOptions() {
      const m = getMember(view.editing);
      const a = Object.assign({}, DEFAULT_AVATAR, m.avatar);
      const mini = (patch) => avatarSVG(Object.assign({}, a, patch), { className: 'mini' });
      const tiles = (field, list) => list.map((o) => `
        <button class="opt" type="button" data-field="${field}" data-value="${o.id}" aria-pressed="${a[field] === o.id}">
          ${mini({ [field]: o.id })}
          <span>${o.label}</span>
        </button>`).join('');

      body.querySelector('#editor-options').innerHTML = `
        <div class="stack">
          <div>
            <span class="field-label">Pozícia v skupine (môže byť aj viac)</span>
            <div class="chips">
              ${POSITIONS.map((p) => `
                <button class="chip" type="button" data-pos="${p.id}" aria-pressed="${(m.positions || []).includes(p.id)}">${p.emoji} ${p.label}</button>`).join('')}
            </div>
          </div>
          <div>
            <span class="field-label">Účes</span>
            <div class="opt-grid">${tiles('hair', HAIR_STYLES)}</div>
          </div>
          <div>
            <span class="field-label">Farba vlasov</span>
            <div class="swatches">${swatches('hairColor', HAIR_COLORS, a.hairColor)}</div>
          </div>
          <div>
            <span class="field-label">Farba pokožky</span>
            <div class="swatches">${swatches('skin', SKIN_TONES, a.skin)}</div>
          </div>
          <div>
            <span class="field-label">Outfit</span>
            <div class="opt-grid">${tiles('outfit', OUTFITS)}</div>
          </div>
          <div>
            <span class="field-label">Farba outfitu</span>
            <div class="swatches">${swatches('outfitColor', OUTFIT_COLORS, a.outfitColor)}</div>
          </div>
          <div>
            <span class="field-label">Doplnok</span>
            <div class="opt-grid">${tiles('accessory', ACCESSORIES)}</div>
          </div>
        </div>`;
    }

    function refreshEditor() {
      const m = getMember(view.editing);
      body.querySelector('#avatar-preview').innerHTML = avatarSVG(m.avatar);
      body.querySelector('#preview-badges').innerHTML = positionBadges(m);
      // zachováme pozíciu posúvania, aby obrazovka "neskákala"
      const y = window.scrollY;
      renderOptions();
      window.scrollTo(0, y);
    }

    function onOptionClick(e) {
      const id = view.editing;
      const pos = e.target.closest('[data-pos]');
      if (pos) {
        togglePosition(id, pos.dataset.pos);
        refreshEditor();
        return;
      }
      const opt = e.target.closest('[data-field]');
      if (!opt) return;
      updateMember(id, (m) => { m.avatar[opt.dataset.field] = opt.dataset.value; });
      refreshEditor();
    }

    /** Leader a maknae môže byť len jeden – pri výbere sa presunie. */
    function togglePosition(memberId, posId) {
      const def = POSITIONS.find((p) => p.id === posId);
      let movedFrom = null;
      update((s) => {
        const m = s.group.members.find((x) => x.id === memberId);
        const list = m.positions || (m.positions = []);
        if (list.includes(posId)) {
          m.positions = list.filter((p) => p !== posId);
          return;
        }
        if (def.unique) {
          for (const other of s.group.members) {
            if (other.id !== memberId && (other.positions || []).includes(posId)) {
              other.positions = other.positions.filter((p) => p !== posId);
              movedFrom = displayName(other);
            }
          }
        }
        list.push(posId);
      });
      if (movedFrom) toast(`${def.emoji} ${def.label} môže byť len jeden – presunuté od: ${movedFrom}`);
    }

    // ---------- Fandom ----------

    function renderFandom() {
      const g = getState().group;
      body.innerHTML = `
        <div class="two-col">
          <section class="card fandom-banner" id="fandom-banner">
            <p class="kicker">✦ Debut ✦</p>
            <h2 class="neon-title" id="banner-group">${esc(g.name)}</h2>
            <p class="banner-fandom">💜 Fandom: <b id="banner-fandom">${esc(g.fandomName)}</b></p>
            <div class="banner-members">
              ${g.members.map((m) => avatarSVG(m.avatar, { className: 'mini' })).join('') || '<span class="muted">Pridaj členov v záložke Členovia</span>'}
            </div>
            ${lightstickHTML(g.lightstick, { className: 'banner-ls' })}
          </section>

          <section class="card stack">
            <label class="field">
              <span class="field-label">Názov skupiny</span>
              <input class="text-input" id="group-name" type="text" maxlength="20" autocomplete="off" value="${esc(g.name)}">
            </label>
            <label class="field">
              <span class="field-label">Názov fandomu (tak sa volajú tvoji fanúšikovia)</span>
              <input class="text-input" id="fandom-name" type="text" maxlength="20" autocomplete="off" value="${esc(g.fandomName)}">
            </label>
            <div>
              <span class="field-label">Farba fandomu</span>
              <div class="swatches" id="fandom-colors">
                ${swatches('fandomColor', FANDOM_COLORS, g.fandomColor)}
                <label class="swatch swatch-custom" title="Vlastná farba">
                  <input type="color" id="fandom-custom" value="${g.fandomColor}" aria-label="Vlastná farba fandomu">
                  <span aria-hidden="true">🎨</span>
                </label>
              </div>
            </div>
            <p class="hint">Farba fandomu zafarbí pódium, svetlá na Comeback Show aj more lightstickov v publiku.</p>
          </section>
        </div>`;

      const groupName = body.querySelector('#group-name');
      groupName.addEventListener('input', () => {
        update((s) => { s.group.name = groupName.value; });
        body.querySelector('#banner-group').textContent = groupName.value;
      });
      groupName.addEventListener('change', () => {
        if (!groupName.value.trim()) {
          update((s) => { s.group.name = DEFAULT_GROUP_NAME; });
          groupName.value = DEFAULT_GROUP_NAME;
          body.querySelector('#banner-group').textContent = DEFAULT_GROUP_NAME;
        }
        checkDebut();
      });

      const fandomName = body.querySelector('#fandom-name');
      fandomName.addEventListener('input', () => {
        update((s) => { s.group.fandomName = fandomName.value; });
        body.querySelector('#banner-fandom').textContent = fandomName.value;
      });

      const setColor = (c) => {
        update((s) => { s.group.fandomColor = c; });
        for (const sw of body.querySelectorAll('#fandom-colors [data-field]')) {
          sw.setAttribute('aria-pressed', String(sw.dataset.value === c));
        }
      };
      body.querySelector('#fandom-colors').addEventListener('click', (e) => {
        const sw = e.target.closest('[data-field]');
        if (sw) setColor(sw.dataset.value);
      });
      body.querySelector('#fandom-custom').addEventListener('input', (e) => setColor(e.target.value));
      for (const inp of body.querySelectorAll('.text-input')) {
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
      }
    }

    // ---------- Lightstick ----------

    function renderLightstick() {
      const g = getState().group;
      const ls = g.lightstick;
      body.innerHTML = `
        <div class="two-col">
          <section class="card ls-stage">
            <div id="ls-preview">${lightstickHTML(ls, { className: 'ls-big' })}</div>
            <p class="muted center-text">Takto budú svietiť ${esc(g.fandomName || 'tvoji fanúšikovia')} v publiku!</p>
          </section>

          <section class="card stack" id="ls-controls">
            <div>
              <span class="field-label">Tvar</span>
              <div class="chips">
                ${LIGHTSTICK_SHAPES.map((s) => `
                  <button class="chip" type="button" data-ls="shape" data-value="${s.id}" aria-pressed="${ls.shape === s.id}">${s.emoji} ${s.label}</button>`).join('')}
              </div>
            </div>
            <div>
              <span class="field-label">Farba</span>
              <div class="swatches">
                ${LIGHTSTICK_COLORS.map((c) => `
                  <button class="swatch" type="button" data-ls="color" data-value="${c}" style="--c: ${c}"
                    aria-label="Farba ${c}" aria-pressed="${c === ls.color}"></button>`).join('')}
              </div>
              <button class="btn btn-ghost btn-small" type="button" data-ls="color" data-value="${g.fandomColor}" style="margin-top: 10px;">
                💜 Farba fandomu
              </button>
            </div>
            <div>
              <span class="field-label">Efekt</span>
              <div class="chips">
                ${LIGHTSTICK_EFFECTS.map((f) => `
                  <button class="chip" type="button" data-ls="effect" data-value="${f.id}" aria-pressed="${ls.effect === f.id}">${f.emoji} ${f.label}</button>`).join('')}
              </div>
            </div>
          </section>
        </div>`;

      body.querySelector('#ls-controls').addEventListener('click', (e) => {
        const b = e.target.closest('[data-ls]');
        if (!b) return;
        update((s) => { s.group.lightstick[b.dataset.ls] = b.dataset.value; });
        const now = getState().group.lightstick;
        body.querySelector('#ls-preview').innerHTML = lightstickHTML(now, { className: 'ls-big' });
        for (const x of body.querySelectorAll('[data-ls]')) {
          if (x.classList.contains('chip') || x.classList.contains('swatch')) {
            x.setAttribute('aria-pressed', String(now[x.dataset.ls] === x.dataset.value));
          }
        }
      });
    }

    render();
  },
};
