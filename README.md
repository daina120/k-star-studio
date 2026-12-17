# K-Star Studio 🎤💜

Webová appka pre malú k-pop hviezdu: vlastná skupina, tanec pred kamerou, spev a fanúšikovia.
Čisté HTML + CSS + JavaScript (ES moduly), bez frameworku a bez inštalácie.

**Súkromie:** všetko beží len v prehliadači. Žiadny server, účty, chat, reklamy ani analytika.
Dáta sú uložené v `localStorage` tohto zariadenia. Kamera a mikrofón sa spracúvajú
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
  dance/pose.js     kamera, MediaPipe, prepočet bodov tela na súradnice nezávislé od vzdialenosti
  dance/moves.js    knižnica pohybov a porovnanie pózy
  dance/figure.js   panáčik, ktorý pohyby predvádza
  dance/game.js     tanečná hra: noty, hodnotenie, combo
  dance/choreo.js   choreo tvorca: ukladanie choreografií a editor časovej osi
  audio/pitch.js    mikrofón, detekcia výšky tónu, záznam
  vocal/melodies.js melódie a hodnotenie spevu
  vocal/effects.js  efekty, prehrávanie, uloženie WAV
  dance/camera.js   spoločné zapnutie kamery (súkromie, načítanie, chyba)
  show/rewards.js   ocenenia a photocards
  screens/          jednotlivé obrazovky (domov, beat lab, …)
vendor/mediapipe/   MediaPipe tasks-vision 0.10.35 + model pose_landmarker_lite (Apache 2.0)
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

## Dance Practice

- **📷 Tancovať s kamerou:** zhora padajú karty pohybov, keď dopadnú na čiaru, treba urobiť pohyb.
  Hodnotí sa len pohyb a rytmus: **Perfect / Great / Good**, inak povzbudivé *Skoro! 💪*.
- **🎯 Tréning pohybov:** jeden pohyb pred kamerou bez hudby, s ukazovateľom zhody v percentách.
- **👆 Bez kamery:** panáčik tancuje a ťuká sa do rytmu (aj keď kamera alebo model nejde).
- Rýchlosť 🐢 0.75× / 🎵 normálne / ⚡ 1.2×, tempo 90–130 BPM, kostra cez video sa dá vypnúť.
- Pred prvým zapnutím kamery sa ukáže vysvetlenie, že obraz nikam neodchádza.

### 🎬 Choreo tvorca

V tanečnej sále je zoznam **Choreografie**. Zabudovaná *Prvá choreografia* sa dá len skopírovať (📋 Kópia),
vlastné sa dajú upravovať (✏️) a zmazať.

- Časová os má **8, 16 alebo 32 taktov**, na každom takte jedna karta pohybu. Prázdny takt = oddych.
- Ovládanie ťukaním: ťukni na takt, potom na pohyb, takt sa vyplní a označí sa ďalší.
- 🎲 doplní prázdne takty náhodne, 🧹 vyčistí všetko (treba ťuknúť 2×), ▶ Ukážka: panáčik celú
  choreografiu zatancuje do beatu a na osi svieti aktuálny takt.
- Pri skrátení dĺžky sa pohyby za koncom nestratia, po predĺžení sa vrátia.
- Všetko sa hneď ukladá (`choreos` v `localStorage`). Rekord sa ráta pre každú choreografiu zvlášť.

MediaPipe (`@mediapipe/tasks-vision` 0.10.35) a model `pose_landmarker_lite.task` sú v `vendor/mediapipe/`
(asi 27 MB). Načítajú sa až pri otvorení tanečnej sály a potom fungujú aj offline. Verzia 0.10.35 je
zvolená zámerne: má aj variant bez SIMD pre staršie tablety. Knižnica však potrebuje **Chrome 85+**
(Safari 14.1+). Na staršom prehliadači appka ponúkne režim bez kamery.

**Testovanie bez kamery:** otvor `http://localhost:8000/?fakepose#/dance`. Namiesto kamery sa „telo“
vyrobí z panáčika (dokonalá tanečníčka), takže sa dá prejsť celá hra. `?debug` ukáže uhly rúk.

## Vocal Studio

- **🎵 Spievanie:** 6 krátkych originálnych melódií (5–7 tónov). ▶ Vypočuť zahrá vzor, 🎤 Spievať
  odpočíta 3-2-1 a melódia beží ako čiary. Hlas je svietiaca bodka na čiare „teraz“. Každý tón dostane
  Perfect / Great / Good / Skoro, na konci je presnosť v % a fanúšikovia. Spev o oktávu vyššie či nižšie
  sa ráta ako správny. Melódia sa dá posunúť ⬇️ nižšie / ⬆️ vyššie (o 4 poltóny), aby sedela hlasu.
- **🎙️ Nahrávanie:** max. 30 s, efekty 🏔️ Ozvena, 🏟️ Koncertná sála, 🤖 Robot, 🐿️ Veverička, 🐻 Medveď.
  💾 Uložiť vyrobí súbor WAV s efektom a ponúkne ho na stiahnutie do zariadenia. Inak nahrávka zmizne
  pri odchode z obrazovky, nikam sa neposiela.
- Výška tónu sa zisťuje autokoreláciou (variant YIN) v `js/audio/pitch.js`, bez knižníc.
- **Testovanie bez mikrofónu:** `http://localhost:8000/?fakemic#/vocal` namiesto mikrofónu „spieva“
  generovaný tón presne podľa melódie.

### Ako pridať novú melódiu

V `js/vocal/melodies.js` pridaj položku do `MELODIES`:

```js
{ id: 'moja', name: 'Moja melódia', emoji: '🌈', bpm: 84,
  notes: [[60, 1], [62, 1], [64, 2], [62, 1], [60, 2]] },  // [MIDI tón, dĺžka v dobách]
```

MIDI 60 = c1 (stredné C), 62 = d1, 64 = e1, 65 = f1, 67 = g1, 69 = a1, 71 = h1, 72 = c2.
Pre detský hlas je najpohodlnejší rozsah 60–72.

## Comeback Show

- **🎤 Vystúpenie:** vyberie choreografiu, beat a pódiový outfit (vlastné outfity členov alebo jeden
  outfit a farba pre celú skupinu). Tancuje s kamerou alebo ťukaním. Na pódiu tancuje jej skupina,
  svetlá sú vo farbe fandomu a publikum máva lightstickmi do rytmu (pri combe 5+ ešte divokejšie).
  Na konci je **fan chant**: na obrazovke sa postupne objavia mená členov, skupiny a fandomu.
- **Odmena:** fanúšikovia (dvakrát viac ako v Dance Practice), ocenenia a photocards.
- **🃏 Photocards:** za každé vystúpenie 1 karta náhodného člena, za ⭐⭐⭐ dve. Karty sú bežné,
  ✨ trblietavé alebo 🌟 špeciálne (lepšie vystúpenie = väčšia šanca). Karta si pamätá outfit
  z vystúpenia. V zbierke sa dajú filtrovať podľa člena, ťuknutím sa karta zväčší a otočí.
- **🏆 Ocenenia:** 🌱 Rookie of the Year (prvé vystúpenie), 🏅 Bonsang (⭐⭐), 🏆 Daesang (⭐⭐⭐
  s aspoň 8 pohybmi), 💃 Best Performance (combo 10), 🎤 Best Vocal (melódia na 80 %),
  💜 Fan's Choice (1 000 fanúšikov). Každé ocenenie pridá aj fanúšikov. Podmienky sú
  v `AWARDS` v `js/show/rewards.js`.

## Ako pridať nový pohyb

V `js/dance/moves.js` pridaj položku do poľa `MOVES`:

```js
{
  id: 'airplane', name: 'Airplane', emoji: '✈️',
  hint: 'Rozpaž ruky ako lietadlo.',
  poses: [{
    arms: { L: [0, 0], R: [0, 0] },              // uhly [rameno, predlaktie] pre panáčika
    match: [{ seg: 'LUA' }, { seg: 'LFA' }, { seg: 'RUA' }, { seg: 'RFA' }],
  }],
},
```

- **Uhly** (v stupňoch) sa merajú od vodorovnej čiary smerom von od tela: `0` = do strany, `90` = hore,
  `-90` = dole pozdĺž tela, `180` = cez telo na druhú stranu. `L` je ľavá strana tanečníčky
  (v zrkadle na obrazovke vľavo). Nohy: `legs: { L: [stehno, lýtko] }`, náklon bokov: `lean`.
- **`match`** hovorí, čo sa porovnáva s kamerou: segmenty `LUA/RUA` (rameno), `LFA/RFA` (predlaktie),
  `LTH/RTH`, `LSH/RSH` (noha), alebo kontroly `handsTogether`, `handsAboveHead`, `handAboveHead`,
  `handsBelowHead`, `handOnHip`, `lean`, `footOut`. Každá môže mať váhu `w` a toleranciu `tol: [plný bod, nula]`.
  Časti s `w ≥ 1` sú hlavné: keď niektorá vôbec nesedí, skóre výrazne klesne.
- Viac kľúčových póz (napr. Wave) = viac položiek v `poses`, vyhodnocujú sa na po sebe idúcich dobách.
- `mirrorOk: true` = pohyb sa smie spraviť ľavou aj pravou rukou.
- Pohyb pridaj aj do `DEFAULT_CHOREO` v `js/dance/game.js`, ak má byť v hre.

Rýchla kontrola: v konzole prehliadača na stránke appky sa dá vypísať, ako veľmi sa pohyby navzájom
zamieňajú (každý by mal sám so sebou dávať ~1.00 a s ostatnými menej ako 0.42):

```js
const M = await import('/js/dance/moves.js'); const F = await import('/js/dance/figure.js');
M.MOVES.map(a => a.id + ': ' + M.MOVES.map(b => Math.max(...M.moveVariants(b).flat()
  .map(p => M.scorePose(F.joints(a.poses[0]), p).score)).toFixed(2)).join(' '));
```

Hranice hodnotení (Perfect od 0.78, Great od 0.6, Good od 0.42) sú v `GRADES` v `js/dance/game.js`.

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
- [x] Fáza 3 – Dance Practice MVP (čaká na vyskúšanie s kamerou na tablete)
- [x] Fáza 4 – Choreo tvorca
- [x] Fáza 5 – Vocal Studio (mikrofón ešte treba vyskúšať na tablete)
- [x] Fáza 6 – Comeback Show, ocenenia, photocards
