# K-Star Studio 🎤💜

Webová appka pre malú k-pop hviezdu: vlastná skupina, tanec pred kamerou, spev a fanúšikovia.
Čisté HTML + CSS + JavaScript (ES moduly), bez frameworku a bez inštalácie.

**Súkromie:** všetko beží len v prehliadači. Žiadny server, účty, chat, reklamy ani analytika.
Dáta sú uložené v `localStorage` tohto zariadenia. Kamera a mikrofón (neskoršie fázy) sa spracúvajú
výlučne lokálne, obraz ani zvuk nikdy neopustia zariadenie.

## Ako spustiť

Appka sa musí otvoriť cez lokálny server (ES moduly a service worker nefungujú cez `file://`).

- **VS Code:** rozšírenie *Live Server* → pravým na `index.html` → *Open with Live Server*.
- **Terminál:** v priečinku projektu spusti
  ```bash
  python3 -m http.server 8000
  ```
  a otvor <http://localhost:8000>.

Po prvom načítaní funguje appka aj offline (service worker `sw.js`, stratégia network-first).

## Spustenie na tablete

Kamera a mikrofón fungujú len na `https://` alebo na `localhost`. Ak otvoríš appku z počítača
na tablete cez adresu typu `http://192.168.x.x:8000`, beaty pôjdu, ale **kamera a mikrofón nie**.

Odporúčanie: nahraj priečinok na bezplatný hosting s https:

- **GitHub Pages:** nahraj súbory do repozitára → *Settings → Pages → Deploy from branch*.
- **Netlify:** na <https://app.netlify.com/drop> pretiahni celý priečinok projektu.

Na tablete potom stránku otvor a pridaj na plochu:

- **iPad (Safari):** Zdieľať → *Pridať na plochu*.
- **Android (Chrome):** menu ⋮ → *Inštalovať aplikáciu* / *Pridať na plochu*.

## Štruktúra

```
index.html          kostra stránky
manifest.json       PWA manifest
sw.js               service worker (offline)
icon.svg, icons/    ikony appky (PNG generuje tools/make_icons.py)
css/style.css       celý vizuálny štýl
js/
  main.js           navigácia (hash #/…) a štart appky
  store.js          ukladanie do localStorage
  ui/ui.js          spoločné pomôcky (toast, trblietky, escape)
  audio/beats.js    generátor beatov (Web Audio) + tap tempo
  data/korean.js    frázy pre „Kórejčinu na deň“
  group/avatar.js   kreslenie avatarov (SVG z jednoduchých tvarov)
  group/lightstick.js  kreslenie lightsticku a jeho efektov
  screens/          jednotlivé obrazovky (domov, beat lab, …)
vendor/             (fáza 3) MediaPipe + model, stiahnuté lokálne
```

Každá obrazovka je modul `{ title, mount(el) }`, ktorý vráti upratovaciu funkciu
(zastaví beat, kameru a pod.). Novú obrazovku pridáš do `ROUTES` v `js/main.js`.

## Ako pridať novú kórejskú frázu

Otvor `js/data/korean.js` a na koniec poľa `PHRASES` pridaj riadok:

```js
{ ko: '좋아요', roman: 'joayo', sk: 'Páči sa mi to', note: 'Keď sa ti niečo páči.' },
```

`note` je nepovinné (môže byť `''`). Fráza dňa sa vyberá podľa dátumu, takže nová fráza
sa automaticky zaradí do striedania.

## Ako pridať nový pohyb

*(Doplní sa vo fáze 3 – Dance Practice.)*

## Ako pridať nový štýl beatu

V `js/audio/beats.js` pridaj položku do `BEAT_STYLES`. Vzory sa píšu ako 16 znakov na takt:

| stopa | znaky |
|---|---|
| `kick`, `snare`, `hat` | `x` úder, `X` dôrazný úder, `o` otvorený hi-hat, `.` ticho |
| `bass` | `x` základný tón akordu, `o` o oktávu vyššie, `5` kvinta, `3` tercia |
| `synth` | `x` akord, `a` arpeggio, `p` plocha (pad) na celý takt |

`chords` je postupnosť štyroch akordov (napr. `['Am', 'F', 'C', 'G']`), jeden na takt.

## Ako pridať nový účes, outfit alebo doplnok avatara

V `js/group/avatar.js`:

1. pridaj položku do zoznamu `HAIR_STYLES`, `OUTFITS` alebo `ACCESSORIES` (napr. `{ id: 'wavy', label: 'Vlnité' }`),
2. do príslušnej funkcie (`hairBack`/`hairFront`, `outfit`, `accessory`) doplň `case 'wavy':` s SVG tvarmi.

Avatar má viewBox 200 × 240, hlava má stred v bode (100, 95), telo začína okolo y = 160.
Farby sa pridávajú do polí `HAIR_COLORS`, `SKIN_TONES`, `OUTFIT_COLORS`.

## Tipy a obmedzenia

- **Zvuk na iPade:** Safari pustí zvuk až po prvom dotyku obrazovky (to appka rieši). Na starších
  iOS (pred 17) môže prepínač tichého režimu stlmiť beaty.
- **Výslovnosť po kórejsky:** používa hlas zariadenia (`speechSynthesis`). Ak zariadenie nemá
  kórejský hlas, appka ukáže aspoň výslovnosť písmom. Na iPade sa dá doinštalovať:
  *Nastavenia → Prístupnosť → Predčítaný obsah → Hlasy → Kórejčina* (vyber hlas Yuna, ideálne
  vo verzii *Vylepšený*). Na Linuxe má systém zvyčajne len robotický hlas eSpeak – appka to
  zistí a upozorní na to; na tablete znie výslovnosť oveľa prirodzenejšie.
- **Vymazanie dát:** v nástrojoch pre vývojárov prehliadača zmaž `localStorage` kľúč `kstar-studio`.

## Stav práce

- [x] Fáza 1 – kostra, štýl, PWA, domov s Kórejčinou na deň, ukladanie, beaty + tap tempo
- [x] Fáza 2 – Moja skupina (avatary, fandom, lightstick)
- [ ] Fáza 3 – Dance Practice MVP
- [ ] Fáza 4 – Choreo tvorca
- [ ] Fáza 5 – Vocal Studio
- [ ] Fáza 6 – Comeback Show, ocenenia, photocards
