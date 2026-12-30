// Textgenerator von Tippwerk: baut für jede Lektion passende Übungstexte.
// Harte Regeln: nur erlaubte Zeichen, keine doppelten oder Rand-Leerzeichen, Länge passend.
// Reine Logik ohne DOM, damit Node-Tests das Modul laden können.

import { WORDS } from './words-de.js';
import { SENTENCES, PARAGRAPHS } from './texts-de.js';
import { lessonById } from './course.js';
import { weakestKeys } from './stats.js';

// ---------------------------------------------------------------------------
// Kleine Helfer

const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => (a && a.length ? a[rnd(a.length)] : null);

function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    const t = r[i]; r[i] = r[j]; r[j] = t;
  }
  return r;
}

// items: [{t, w}] -> t (gewichteter Zufall)
function weighted(items) {
  if (!items || !items.length) return null;
  let total = 0;
  for (const it of items) total += it.w;
  let r = Math.random() * total;
  for (const it of items) {
    r -= it.w;
    if (r <= 0) return it.t;
  }
  return items[items.length - 1].t;
}

function toSet(chars) {
  if (chars instanceof Set) return new Set(chars);
  if (Array.isArray(chars)) return new Set([...chars.join('')]);
  return new Set([...String(chars || '')]);
}

function fits(s, set) {
  for (const c of s) if (!set.has(c)) return false;
  return true;
}

function hasAny(s, set) {
  for (const c of s) if (set.has(c)) return true;
  return false;
}

function countIn(s, set) {
  let n = 0;
  for (const c of s) if (set.has(c)) n += 1;
  return n;
}

const isUpper = (c) => c !== c.toLowerCase() && c.toUpperCase() === c;
const isLower = (c) => /[a-zäöüß]/.test(c);
const isDigit = (c) => c >= '0' && c <= '9';
const VOWELS = new Set([...'aeiouäöü']);

function hasUpper(set) {
  for (const c of set) if (isUpper(c)) return true;
  return false;
}

function cap(s) {
  if (!s) return s;
  const f = s[0].toUpperCase();
  return f.length === 1 ? f + s.slice(1) : s;
}

// Anteil der Zeichen aus `set` an allen Nicht-Leerzeichen.
function ratioIn(text, set) {
  let all = 0;
  let hit = 0;
  for (const c of text) {
    if (c === ' ') continue;
    all += 1;
    if (set.has(c)) hit += 1;
  }
  return all ? hit / all : 0;
}

// Fügt nur Ergebnisse zusammen, wenn kein Teil fehlt (null).
const J = (...xs) => (xs.some((x) => x === null || x === undefined) ? null : xs.join(''));

// ---------------------------------------------------------------------------
// Finger und Grundreihen-Anker

const HOME_ROW = 'asdfjklö';
// Grundreihen-Taste des Fingers, der das Zeichen tippt (deutsches Layout).
const FINGER_HOME = {
  a: 'qay1!<',
  s: 'wsx2"',
  d: 'edc3§€',
  f: 'rtfgvb456$%&',
  j: 'zuhjnm7/',
  k: 'ik,;8(',
  l: 'ol.:9)',
  'ö': 'pöäüß?-_0=+*#\'',
};
const HOME_OF = {};
for (const [home, keys] of Object.entries(FINGER_HOME)) for (const k of keys) HOME_OF[k] = home;

// Anker für eine neue Taste: Grundreihen-Taste desselben Fingers,
// für Grundreihen-Tasten selbst der Zeigefinger-Anker F bzw. J.
function anchorOf(k, set) {
  const low = k.toLowerCase();
  if (low === 'f' || low === 'j') return null;
  let a = null;
  if ('asd'.includes(low)) a = 'f';
  else if ('klö'.includes(low)) a = 'j';
  else a = HOME_OF[low] || null;      // '@' liegt je nach Gerät anders: kein Anker
  return a && a !== low && set.has(a) ? a : null;
}

// ---------------------------------------------------------------------------
// Wortschatz

// Ergänzung zu WORDS: echte Wörter, die vor allem frühen Lektionen (wenige Tasten) helfen.
const EXTRA_RAW = `
Aal Aas Ass Saal Kalk Fass Fall Skala Salsa Kajak Öl fad las lad
Hals Glas Gas Gala Saga Hall Gag Jagd half sag lag sah kahl fahl aha
Lied Seil Keil Kies Kiesel Feige Geige Seife Siegel Segel Igel Esel Hefe Fee Elle Fell Delle Kelle
Halle Falle Galle Gasse Kessel Sessel Diesel Flegel Seele Glied Gilde Diele Fliege Allee Idee
egal edel Ekel eilig heikel ledig selig fidel legal leise gefiel jede jedes sei seid sieh siehe Sieg
lasse fasse hasse sage lege liege lade heile gehe
Rad Rede Reise Ruhe ruf rufe Uhr Ufer Ruder Feuer Feier Eier Geier Reiher Frisur Kur Kurs Laus aus auf
rauf darauf heraus Frau grau Grad Gras Reis Riese Riegel Regel Rudel Kuss Fluss Guss Gurke Garage sauer
Dauer Gerede gerade Erde Herd Herde Kerl Ferse Ferkel Ader Adler Leder Feder Lieder Kugel Kuh Juli Geduld
ruhig Kurier
Zeit Ziel Zug Tee Tat Tal Test Tier Zahl Satz Katze Hitze Hut Ast Rest Last Gast Haut Zettel Zelt Kiste
Liste Lust Durst Rat Tasse Tafel Kater Stuhl Saft Duft Luft Heft Kraft Gift Stift Tatze sitzt lustig fertig
Wort Wolf Welt Wahl Ort Rose Hose Dose Wolke Hof Sofa Foto Oase Wiese Wurst Wetter Wasser Tor Zoo Kino Idol
Post Park Pause Papier Pferd Quelle Qual Quiz Quark quer Quote Quadrat Qualle Aquarell Quartier quasi Quirl
Paket Pass Pilot Pirat Pokal Politik Polizei Preis Profi Puls Pulli Pudel Puder Pfote Pfeil Pfad Pflaster
Pfeife Spiel Sport Spur Suppe Tipp Kappe Klappe Lippe Gruppe Treppe Lupe Hupe Raupe Pizza Papagei Opa Oper
Kopf Topf Zopf Stopp
Dach Fach Koch Lachs Fuchs Hecke Decke Jacke Zucker dick Ecke Acker Fleck Speck Sack Rock Lack Schal Schule
Schuh Schiff Schaf Schlaf schlecht recht Licht acht Cola City Code Comic Chef Chor Chaos Chip Chat Couch
Clique Socke Glocke Kuchen
Vase Vers Video Villa Viertel Vieh Vogel Mut Milch Mama Mitte Moos Motor
Axt Fax Mix Experte exotisch Export Luxus Texte Praxis Reflex komplex Hexe Taxi Mixer Exil extrem Pixel
Typ Party Yoga System Rhythmus Hobby Pony Handy Baby Gymnasium Physik Psyche Lyrik Olympia Pyramide Mythos
Asyl Zypresse Hockey Jockey Joystick Yacht Yeti Playlist Spray typisch
E-Mail T-Shirt x-Achse y-Achse E-Auto E-Gitarre Tee-Ei Jo-Jo E-Sport U-Bahn S-Bahn Make-up Hip-Hop Check-in
Live-Musik Ja-Wort
`;

// Seltene oder abwertende Wörter, die in Übungen eher stören.
const BLOCK = new Set(['Haff', 'Hag', 'Kaff']);
const POOL = [...new Set([...WORDS, ...EXTRA_RAW.split(/\s+/)].filter((w) => w && !BLOCK.has(w)))];

// Kurze Sätze für die Zeit vor der Großschreibung (werden nach erlaubten Zeichen gefiltert).
const PHRASES = [
  'lass das', 'lass das fass', 'sag ja', 'das glas lag da', 'sag das',
  'das glas fiel', 'sie sah das eis', 'die fliege fiel', 'da lag geld', 'sie lag da', 'leise lief sie',
  'die idee gefiel ihr', 'die frau las', 'der hase lief', 'er sah das rad', 'er rief sie', 'ihr seid leise',
  'frag die frau', 'der kies lag auf der erde', 'sie fuhr ruhig', 'ruf sie', 'das fass ist leer',
  'es ist kalt', 'die zeit ist kurz', 'er hat zeit', 'das ist gut', 'der tee ist kalt', 'sie sitzt da',
  'die katze sitzt still', 'der hut ist alt', 'der zug ist da', 'es ist fast zu kalt', 'sie hat das heft',
  'der kater ist faul', 'die tasse ist leer', 'das heft liegt hier', 'hier ist es ruhig', 'der hase sitzt still',
  'sie sagt ja', 'das ist sehr gut', 'der tag ist kurz', 'die luft ist klar', 'das ziel ist klar',
  'heute ist es kalt', 'die tafel ist leer', 'er sagt es laut', 'die kiste ist leer',
  'wo ist der hut?', 'wer ist da?', 'der weg ist weit', 'das wort ist kurz', 'das wetter ist gut',
  'das wasser ist kalt', 'so ist es', 'der wolf heult laut', 'die kuh frisst gras', 'oft ist es kalt',
  'der stuhl ist frei', 'wo ist das rad?', 'es war sehr kalt', 'das zelt steht dort', 'sie hat heute frei',
  'jeder tag ist gut', 'der zug hielt kurz', 'die rose ist rot', 'der hof ist leer', 'die hose ist zu kurz',
  'das foto ist toll', 'die post ist da', 'der park ist still', 'das spiel ist aus', 'die pause ist kurz',
  'er spielt gitarre', 'der platz ist frei', 'die suppe ist kalt', 'die quelle ist klar', 'das paket ist da',
  'sie spart geld', 'pass gut auf', 'hol die post', 'der pilot ist da', 'opa liest die post',
  'ich sehe dich', 'ich hoffe, es klappt', 'das ist richtig', 'ich koche heute suppe', 'das dach ist dicht',
  'der fuchs ist schlau', 'die jacke ist dick', 'es ist leicht', 'auch das ist gut', 'doch das ist es',
  'sie lacht laut', 'ich suche das heft', 'sie hat recht', 'es ist schlecht', 'der tisch ist leer',
  'ich hoffe, du hast zeit', 'sag es, ich höre zu', 'ach, so ist das', 'ja, das ist richtig',
  'pass auf, es ist glatt', 'sei leise, er liest', 'ich trage die jacke', 'der chef ist da',
  'ich komme gleich', 'im mai ist es warm', 'der himmel ist klar', 'mir ist warm', 'der vater kocht',
  'er kommt gleich', 'es ist mir egal', 'die maus ist weg', 'mach es gut', 'ich mag das',
  'wie viel kostet das?', 'er hat viel zeit', 'das meer ist ruhig', 'der film ist gut',
  'mit dem rad zur schule', 'die milch ist kalt', 'wir mögen musik', 'das ist mir zu viel',
  'sie malt gerade', 'er kauft milch', 'die uhr ist kaputt', 'das wetter ist mild', 'das zimmer ist hell',
  'der vogel sitzt auf dem dach', 'mama kocht heute',
  'der text ist kurz', 'das taxi ist da', 'die hexe lacht', 'das ist exakt', 'der text ist fertig',
  'die axt ist scharf', 'der mixer ist laut',
  'die party war toll', 'yoga tut gut', 'das system ist alt', 'der rhythmus ist gut', 'die playlist ist super',
  'er spielt hockey', 'die e-mail ist da', 'das t-shirt ist rot', 'das e-auto ist leise',
  'wir gehen nach hause', 'der bus kommt bald', 'das buch ist neu', 'ich habe keine zeit',
  'morgen ist ein neuer tag', 'wir lernen jeden tag', 'die sonne scheint', 'der hund bellt laut',
  'ein kind spielt im garten', 'die bank ist neben der post', 'wir fahren mit der bahn', 'das essen ist fertig',
  'ich lese ein buch', 'er wohnt in einer kleinen stadt', 'die sonne geht unter', 'bitte schreib mir bald',
  'ich bin gleich wieder da', 'heute ist ein guter tag', 'das fenster ist offen', 'wir sehen uns morgen',
];

// Häufige deutsche Buchstabengruppen (Silben, Bigramme, Vorsilben, Endungen).
const CLUSTERS = (
  'ei ie au eu äu ch sch ck st sp pf tz ng nk qu ss ll ff tt mm nn rr en er el em es et ge be de te le ne re se ' +
  'he ve ze ver zer ent ung heit keit lich isch chen ig ein und der die das ich ach ech och uch aus auf bei mit ' +
  'vor ab an um zu ur un ob is it in im am al as at ar or ür ör är üb üh üß äß aß uß ße ßt ös öl ät äh äl ger ' +
  'ber ter ler ner ser sel gel kel hel del str spr schl schr schw zw kl kr gr gl fr fl dr tr pr pl br bl ste ' +
  'sta sto stu spa spi spo'
).split(' ');

// Echte großgeschriebene Abkürzungen und Zweibuchstabenwörter für die Umschalttaste.
const ABBR = ['PC', 'TV', 'EU', 'DJ', 'SMS', 'USB', 'GPS', 'CD', 'DVD', 'ABC', 'WC', 'VIP', 'WLAN', 'PDF', 'DNA'];
const CAP2 = ['Ja', 'Da', 'So', 'Du', 'Er', 'Es', 'Wo', 'Ob', 'Am', 'Im', 'Um', 'An', 'In', 'Zu', 'Ei', 'Oh', 'Na', 'Ab'];

const CONTRACTIONS = ["geht's", "gibt's", "hab's", "war's", "hat's", "wie's", "ging's", "mach's", "nimm's"];

const wordCache = new Map();

// Echte Wörter, deren Zeichen alle erlaubt sind. Ohne erlaubte Großbuchstaben (oder mit
// cased=false) wird alles kleingeschrieben. Wörter mit `prefer`-Zeichen kommen zuerst.
export function wordsForChars(chars, { prefer = '', cased = true } = {}) {
  const set = toSet(chars);
  const keepCase = cased && hasUpper(set);
  const key = [...set].sort().join('') + (keepCase ? '|C' : '|l');
  let base = wordCache.get(key);
  if (!base) {
    const seen = new Set();
    base = [];
    for (const w of POOL) {
      const v = keepCase ? w : w.toLowerCase();
      if (!v || seen.has(v) || !fits(v, set)) continue;
      seen.add(v);
      base.push(v);
    }
    wordCache.set(key, base);
  }
  const pref = toSet(prefer);
  pref.delete(' ');
  if (!pref.size) return base.slice();
  const withP = [];
  const without = [];
  for (const w of base) (hasAny(w, pref) ? withP : without).push(w);
  withP.sort((a, b) => countIn(b, pref) / b.length - countIn(a, pref) / a.length);
  return withP.concat(without);
}

// ---------------------------------------------------------------------------
// Kontext je Lektion

const memo = new Map();
function cached(ctx, name, fn) {
  const key = ctx.key + '#' + name;
  if (!memo.has(key)) memo.set(key, fn());
  return memo.get(key);
}

function makeCtx({ chars, newKeys = '', length = 100, kind = 'test', unitIndex = 0, n = 1, id = '' }) {
  const set = toSet(chars);
  const keys = [...new Set([...String(newKeys || '')])].filter((c) => c !== ' ' && set.has(c));
  const newSet = new Set(keys);
  const L = Math.max(12, Math.round(Number(length) || 100));
  const lowerLetters = [...set].filter(isLower);
  return {
    key: `${id}|${[...set].sort().join('')}|${keys.join('')}`,
    set, kind, n, unit: Number(unitIndex) || 0,
    newKeys: keys, newSet,
    L, min: Math.ceil(L * 0.8), max: Math.floor(L * 1.2),
    upper: hasUpper(set), comma: set.has(','), period: set.has('.'),
    lowerLetters,
    newLetters: keys.filter(isLower),
    newMarks: keys.filter((c) => c === ',' || c === '.' || c === '-'),
    baseLetters: lowerLetters.filter((c) => !newSet.has(c)),
    digits: [...'0123456789'].filter((d) => set.has(d)),
  };
}

// Tokens mit einfachem Leerzeichen aneinanderreihen, bis die Ziellänge erreicht ist.
function fillTokens(next, ctx, { target = ctx.L, min = ctx.min, max = ctx.max, repeat = 1 } = {}) {
  const out = [];
  let len = 0;
  let skips = 0;
  for (let guard = 0; guard < 900 && len < target; guard++) {
    let t = next(out);
    if (typeof t !== 'string') continue;
    t = t.replace(/ {2,}/g, ' ').trim();
    if (!t) continue;
    if (repeat > 0 && out.slice(-repeat).includes(t) && skips < 25) { skips += 1; continue; }
    const add = t.length + (out.length ? 1 : 0);
    if (len + add > max) {
      if (len >= min) break;
      continue;
    }
    out.push(t);
    len += add;
    skips = 0;
  }
  return out.join(' ');
}

function valid(text, ctx, minRatio = 0.42) {
  if (typeof text !== 'string' || !text) return false;
  if (text !== text.trim() || text.includes('  ')) return false;
  if (text.length < ctx.min || text.length > ctx.max) return false;
  if (!fits(text, ctx.set)) return false;
  if ((ctx.kind === 'intro' || ctx.kind === 'drill') && ctx.newSet.size && ratioIn(text, ctx.newSet) < minRatio) return false;
  return true;
}

// Notlösung, die alle Regeln sicher einhält: Dreiergruppen der neuen (sonst erlaubten) Tasten.
function fallback(ctx) {
  let src = ctx.newKeys.length ? ctx.newKeys : [...ctx.set].filter((c) => c !== ' ' && /[a-zäöüA-ZÄÖÜ]/.test(c));
  if (!src.length) src = [...ctx.set].filter((c) => c !== ' ');
  if (!src.length) return '';
  const out = [];
  let len = 0;
  for (let i = 0; len < ctx.L * 0.9; i++) {
    const k = src[i % src.length];
    const g = k + k + k;
    const add = g.length + (out.length ? 1 : 0);
    if (len + add > ctx.max) break;
    out.push(g);
    len += add;
  }
  return out.join(' ');
}

// ---------------------------------------------------------------------------
// Bausteine: Fragmente echter Wörter, Silben, Kunstwörter

// Ein Teilstück w[i..j) ist brauchbar, wenn es keine Buchstabenverbindung (ch, ck, qu)
// zerschneidet und nicht mit einem Bindestrich beginnt oder endet.
function cleanCut(w, i, j) {
  const first = w[i];
  const last = w[j - 1];
  if (first === '-' || last === '-') return false;
  if ((last === 'c' || last === 'q') && j < w.length) return false;
  const prev = w[i - 1];
  if (prev === 'c' && (first === 'h' || first === 'k')) return false;
  if (prev === 'q' && first === 'u') return false;
  return true;
}

// Teilstücke (2 bis 5 Zeichen) echter Wörter mit neuen Tasten, gewichtet nach Häufigkeit.
function fragmentItems(ctx) {
  return cached(ctx, 'frag', () => {
    const counts = new Map();
    const words = wordsForChars(ctx.set, { cased: false });
    for (const w of words) {
      if (!hasAny(w, ctx.newSet)) continue;
      for (let len = 2; len <= 5; len++) {
        for (let i = 0; i + len <= w.length; i++) {
          if (!cleanCut(w, i, i + len)) continue;
          const f = w.slice(i, i + len);
          const k = countIn(f, ctx.newSet);
          if (!k || k / len < 0.4) continue;
          counts.set(f, (counts.get(f) || 0) + 1);
        }
      }
    }
    // Längere Stücke nur, wenn sie in mehreren Wörtern vorkommen.
    const all = [...counts].filter(([t, c]) => t.length <= 2 || c >= 2);
    return all.map(([t, c]) => ({ t, w: Math.sqrt(c) }));
  });
}

// Silben und Buchstabengruppen aus erlaubten Zeichen.
function syllableItems(ctx) {
  return syllableGroups(ctx).all;
}

// Wie syllableItems, aufgeteilt in Gruppen mit neuen Tasten (withNew) und ohne (other).
function syllableGroups(ctx) {
  return cached(ctx, 'sylGroups', () => {
    const map = new Map();
    const add = (t, w) => {
      if (!t || t.length < 2 || !fits(t, ctx.set)) return;
      map.set(t, (map.get(t) || 0) + w);
    };
    const letters = ctx.lowerLetters.filter((c) => c !== 'ß');
    const vowels = letters.filter((c) => VOWELS.has(c));
    // q nur als qu, c nur in ch/ck/sch: nicht frei mit Vokalen kombinieren; x und y nur nach Vokal.
    const cons = letters.filter((c) => !VOWELS.has(c) && !'qcy'.includes(c));
    const consCV = cons.filter((c) => c !== 'x');
    if (vowels.length) {
      for (const c of CLUSTERS) add(c, 3);
      const counts = new Map();
      for (const w of wordsForChars(ctx.set, { cased: false })) {
        for (let len = 2; len <= 4; len++) {
          for (let i = 0; i + len <= w.length; i++) {
            const f = w.slice(i, i + len);
            if (f.includes('-') || !cleanCut(w, i, i + len) || ![...f].some((c) => VOWELS.has(c))) continue;
            counts.set(f, (counts.get(f) || 0) + 1);
          }
        }
      }
      // Nur Gruppen, die in mehreren Wörtern vorkommen (seltene Bruchstücke wirken zufällig).
      const minCount = { 2: 2, 3: 3, 4: 4 };
      for (const [f, c] of counts) if (c >= minCount[f.length]) add(f, Math.sqrt(c));
      for (const v of vowels) {
        for (const c of consCV) add(c + v, 0.5);
        for (const c of cons) add(v + c, 0.3);
      }
      if (ctx.set.has('y')) {
        for (const c of 'tsplmrhg') add(c + 'y', 0.6);
        for (const v of 'aeou') add('y' + v, 0.4);
      }
    } else {
      // Noch keine Vokale: Tastenkombinationen der gelernten Finger.
      for (const a of letters) for (const b of letters) {
        if (a === b) continue;
        add(a + b, 1);
        for (const c of letters) if (b !== c) add(a + b + c, 0.4);
      }
    }
    const all = [...map].map(([t, w]) => ({ t, w }));
    return {
      all,
      withNew: all.filter((it) => hasAny(it.t, ctx.newSet)),
      other: all.filter((it) => !hasAny(it.t, ctx.newSet)),
    };
  });
}

// Silbenwörter als Ersatz, wenn es zu wenige echte Wörter gibt.
function pseudoWords(ctx, count) {
  const items = syllableItems(ctx).filter((it) => it.t.length <= 3);
  const out = new Set();
  for (let i = 0; i < count * 6 && out.size < count; i++) {
    const w = (weighted(items) || '') + (weighted(items) || '');
    if (w.length >= 3 && w.length <= 7 && !/(.)\1\1/.test(w)) out.add(w);
  }
  return [...out];
}

function shortWords(ctx, minLen, maxLen, lower = true) {
  return cached(ctx, `short${minLen}-${maxLen}-${lower}`, () =>
    wordsForChars(ctx.set, { cased: !lower }).filter((w) => w.length >= minLen && w.length <= maxLen && !w.includes('-')));
}

// ---------------------------------------------------------------------------
// Lektionsarten: Buchstaben

function buildInfo(ctx) {
  const groups = ['asdf', 'jklö'].filter((g) => fits(g, ctx.set));
  if (!groups.length) return null;
  let i = 0;
  return fillTokens(() => groups[i++ % groups.length], ctx, { repeat: 0 });
}

// intro: nur neue Tasten und ihre Grundreihen-Anker ("fff jjj fjf jfj").
function buildIntro(ctx) {
  const keys = ctx.newKeys;
  if (!keys.length) return null;
  const anchor = {};
  for (const k of keys) anchor[k] = anchorOf(k, ctx.set);
  const start = keys.length <= 4 ? keys.map((k) => k + k + k) : [];
  let i = 0;
  const next = () => {
    if (i < start.length) return start[i++];
    const k = keys[i++ % keys.length];
    const a = anchor[k];
    const others = keys.filter((x) => x !== k);
    const o = pick(others);
    const pats = [k + k + k];
    if (a) pats.push(a + k + a, k + a + k, a + k + k + a);
    if (o) pats.push(k + o + k, k + o, o + k + o + k);
    const up = k.toUpperCase();
    if (up.length === 1 && up !== k && ctx.set.has(up)) pats.push(up + k);
    return pick(pats);
  };
  return fillTokens(next, ctx, { repeat: 0 });
}

// Großbuchstaben-Paare, abwechselnd linke und rechte Hand ("Ff Jj Dd Kk").
function buildShiftIntro(ctx) {
  const ok = (c) => ctx.set.has(c) && ctx.set.has(c.toUpperCase());
  const w = (c) => (HOME_ROW.includes(c) ? 3 : 1);
  const left = [...'asdfgqwertyxcvb'].filter(ok).map((c) => ({ t: c, w: w(c) }));
  const right = [...'jklöhzuiopnm'].filter(ok).map((c) => ({ t: c, w: w(c) }));
  if (!left.length || !right.length) return null;
  const start = [...'fjdksla'].concat(['ö']).filter(ok);
  let i = 0;
  let side = 0;
  return fillTokens(() => {
    const c = i < start.length ? start[i++] : weighted((side ^= 1) ? left : right);
    return c.toUpperCase() + c;
  }, ctx, { repeat: 1 });
}

// Deutsche Schreibregeln für Übungsmuster: q nur als qu, c nur als ch oder ck.
function germanize(s, ctx) {
  let t = s;
  if (ctx.set.has('u')) t = t.replace(/q(?!u)/g, 'qu');
  const cDigraphs = ['ch', 'ck'].filter((d) => fits(d, ctx.set));
  if (cDigraphs.length) t = t.replace(/c(?![hk])/g, () => pick(cDigraphs));
  return t;
}

// Muster aus neuen und gelernten Tasten (2 bis 5 Zeichen), wenn möglich sprechbar
// (Konsonant-Vokal-Wechsel), sonst freie Tastenfolgen.
function patternToken(ctx) {
  const nl = ctx.newLetters;
  // Gelernte Buchstaben für freie Muster: ohne ß, q, c, x, y (die üben eigene Einheiten).
  const base = ctx.baseLetters.filter((c) => !'ßqcxy'.includes(c));
  const marks = ctx.newMarks;
  if (!nl.length && !marks.length) return null;
  if (marks.length && (!nl.length || Math.random() < 0.4)) {
    const m = pick(marks);
    if (m === ',' || m === '.') {
      const shorts = shortWords(ctx, 2, 4);
      const pref = shorts.filter((w) => hasAny(w, ctx.newSet));
      const w = pick(pref.length && Math.random() < 0.7 ? pref : shorts);
      if (w) return w + m;
    } else if (m === '-') {
      const a = pick(nl.length ? nl : base);
      const b = pick(ctx.lowerLetters.filter((c) => c !== 'ß'));
      if (a && b) return Math.random() < 0.5 ? a + '-' + b : b + '-' + a;
    }
  }
  if (!nl.length) return null;
  const k = pick(nl);
  const vowels = ctx.lowerLetters.filter((c) => VOWELS.has(c));
  const cons = base.filter((c) => !VOWELS.has(c) && !'qcxy'.includes(c));
  let s;
  if (k === 'ß') {
    s = pick(['aß', 'uß', 'ieß', 'eiß', 'äß', 'aße', 'üße', 'ßt', 'ße'].filter((x) => fits(x, ctx.set))) || 'ßßß';
  } else if (k === 'q' && ctx.set.has('u')) {
    s = pick(['qu', 'qua', 'que', 'qui', 'quo', 'aqu', 'equ', 'quer'].filter((x) => fits(x, ctx.set))) || 'qu';
  } else if (vowels.length && Math.random() < 0.7) {
    const v = () => pick(vowels);
    const c = () => pick(cons.length ? cons : nl);
    const k2 = () => (Math.random() < 0.6 ? k : (pick(nl.filter((x) => x !== 'q' && x !== 'ß')) || k));
    s = VOWELS.has(k)
      ? pick([c() + k, k + c(), c() + k + c(), k + c() + k2(), c() + k + k2()])
      : pick([v() + k, k + v(), k + v() + k2(), v() + k + v(), k + v() + k2(), v() + k]);
  } else {
    // Freie Tastenfolge; ß steht nie frei (kommt nur nach Vokalen vor, siehe oben).
    const free = nl.filter((c) => c !== 'ß' && !(c === 'q' && ctx.set.has('u')));
    if (!free.length) return null;
    const len = 2 + rnd(3);
    s = '';
    for (let i = 0; i < len; i++) {
      const useNew = Math.random() < 0.6 || !base.length;
      s += useNew ? pick(free) : pick(base);
    }
    if (!hasAny(s, ctx.newSet)) s = pick(free) + s.slice(1);
  }
  s = germanize(s, ctx);
  if (!s || s.length > 5 || /(.)\1\1\1/.test(s) || /qu.*qu/.test(s) || /c[hk].*c[hk]/.test(s) || !fits(s, ctx.set)) return null;
  return s;
}

// Anker-Muster wie in der Einführung ("ftf", "jzj").
function anchorToken(ctx) {
  const k = pick(ctx.newKeys);
  if (!k) return null;
  const a = anchorOf(k, ctx.set);
  return a ? pick([a + k + a, k + a + k]) : k + k;
}

// drill: Teilstücke echter Wörter, Tastenmuster und Anker-Muster.
function buildDrill(ctx) {
  const frags = fragmentItems(ctx);
  const next = () => {
    const r = Math.random();
    if (frags.length && r < 0.45) return weighted(frags);
    if (r < 0.85) return patternToken(ctx);
    return anchorToken(ctx);
  };
  return fillTokens(next, ctx, { repeat: 1 });
}

function buildShiftDrill(ctx) {
  const cap2 = CAP2.filter((w) => fits(w, ctx.set));
  const abbr = ABBR.filter((w) => fits(w, ctx.set));
  const nouns = cached(ctx, 'nouns5', () =>
    wordsForChars(ctx.set).filter((w) => isUpper(w[0]) && w.length >= 3 && w.length <= 5 && !w.includes('-')));
  const letters = [...'asdfghjklöqwertzuiopyxcvbnm'].filter((c) => ctx.set.has(c) && ctx.set.has(c.toUpperCase()));
  const next = () => {
    const r = Math.random();
    if (r < 0.25 && letters.length) { const c = pick(letters); return c.toUpperCase() + c; }
    if (r < 0.55 && cap2.length) return pick(cap2);
    if (r < 0.75 && abbr.length) return pick(abbr);
    return pick(nouns) || pick(cap2);
  };
  return fillTokens(next, ctx, { repeat: 2 });
}

// combo: häufige Silben und Buchstabengruppen, dazu kurze echte Wörter mit neuen Tasten.
function buildCombo(ctx) {
  const items = syllableItems(ctx);
  const words = cached(ctx, 'comboWords', () =>
    wordsForChars(ctx.set).filter((w) => w.length <= 6 && hasAny(w, ctx.newSet)));
  const groups = syllableGroups(ctx);
  const next = () => {
    const r = Math.random();
    if (words.length && r < 0.25) return pick(words);
    if (groups.withNew.length && r < 0.75) return weighted(groups.withNew);
    return weighted(groups.other) || weighted(items);
  };
  return fillTokens(next, ctx, { repeat: 2 });
}

// Großgeschriebene Wortanfänge echter Substantive ("Sch", "Ha", "Kla").
function buildShiftCombo(ctx) {
  const items = cached(ctx, 'prefixes', () => {
    const counts = new Map();
    for (const w of wordsForChars(ctx.set)) {
      if (!isUpper(w[0]) || w.length < 3 || w.includes('-')) continue;
      for (let len = 2; len <= 4 && len < w.length; len++) {
        if (!cleanCut(w.toLowerCase(), 0, len)) continue;
        const p = w.slice(0, len);
        counts.set(p, (counts.get(p) || 0) + 1);
      }
    }
    const minCount = { 2: 1, 3: 2, 4: 3 };
    return [...counts]
      .filter(([t, c]) => c >= minCount[t.length])
      .map(([t, c]) => ({ t, w: Math.sqrt(c) * (t.length === 2 ? 1.5 : 1) }));
  });
  return fillTokens(() => weighted(items), ctx, { repeat: 2 });
}

function wordGroups(ctx) {
  return cached(ctx, 'wordGroups', () => {
    const all = wordsForChars(ctx.set, { prefer: ctx.newKeys.join('') }).filter((w) => w.length <= 14);
    const withNew = all.filter((w) => hasAny(w, ctx.newSet));
    const other = all.filter((w) => !hasAny(w, ctx.newSet));
    return { all, withNew, other };
  });
}

function buildWords(ctx) {
  const { all, withNew, other } = wordGroups(ctx);
  const fill = all.length < 12 ? pseudoWords(ctx, 24) : [];
  const next = () => {
    const r = Math.random();
    if (withNew.length && r < 0.65) return pick(withNew);
    if (other.length && r < 0.92) return pick(other);
    if (fill.length) return pick(fill);
    return pick(withNew) || pick(other);
  };
  return fillTokens(next, ctx, { repeat: 8 });
}

// ---------------------------------------------------------------------------
// Sätze

// Vor der Großschreibung: Sätze kleingeschrieben, Komma/Punkt nur wenn gelernt.
// Fragen (mit ?) nur, solange es noch gar keine Satzzeichen gibt, sonst passt der Punkt nicht.
function adaptLower(s, ctx) {
  let t = s.toLowerCase();
  if (t.endsWith('?')) {
    if (ctx.set.has('?')) return fits(t, ctx.set) ? t : null;
    if (ctx.period) return null;
    t = t.slice(0, -1);
  }
  t = t.replace(/\.$/, '');
  if (!ctx.comma) t = t.replace(/,/g, '');
  t = t.replace(/ {2,}/g, ' ').trim();
  if (ctx.period) t += '.';
  return t.length >= 8 && fits(t, ctx.set) ? t : null;
}

function phrasePool(ctx) {
  return cached(ctx, 'phrases', () => {
    const out = new Set();
    // Mit Großbuchstaben passen kleingeschriebene Sätze nicht mehr (Substantive).
    if (ctx.upper) return { all: [], withNew: [] };
    for (const p of PHRASES) { const a = adaptLower(p, ctx); if (a) out.add(a); }
    for (const s of SENTENCES) { const a = adaptLower(s, ctx); if (a) out.add(a); }
    const all = [...out];
    return { all, withNew: all.filter((p) => hasAny(p, ctx.newSet)) };
  });
}

function sentenceWords(ctx) {
  return cached(ctx, 'sentWords', () => {
    const all = wordsForChars(ctx.set).filter((w) => w.length <= 10);
    return { all, withNew: all.filter((w) => hasAny(w, ctx.newSet)) };
  });
}

// Ein Pseudo-Satz: bevorzugt ein passender echter Satz, sonst 3 bis 6 erlaubte Wörter.
// mustNew: der Satz soll sicher eine neue Taste enthalten (falls möglich).
function pseudoSentence(ctx, mustNew = false) {
  const ph = phrasePool(ctx);
  const sw = sentenceWords(ctx);
  // Viele passende Sätze: nur echte Sätze; wenige: mit Wortreihen mischen.
  const pPhrase = ph.all.length >= 12 ? 1 : Math.min(0.85, 0.3 + ph.all.length / 20);
  const needNew = mustNew && ctx.newSet.size > 0;
  if (ph.all.length && Math.random() < pPhrase && (!needNew || ph.withNew.length || !sw.withNew.length)) {
    if (needNew && ph.withNew.length) return pick(ph.withNew);
    return ph.withNew.length && Math.random() < 0.6 ? pick(ph.withNew) : pick(ph.all);
  }
  if (!sw.all.length) return null;
  const n = 3 + rnd(4);
  const ws = [];
  for (let i = 0, guard = 0; i < n && guard < 30; guard++) {
    const first = needNew && i === 0 && sw.withNew.length;
    const w = first || (sw.withNew.length && Math.random() < 0.5) ? pick(sw.withNew) : pick(sw.all);
    if (ws.includes(w) && sw.all.length > n) continue;
    ws.push(w);
    i++;
  }
  if (ctx.comma && ws.length >= 4 && Math.random() < 0.3) ws[1 + rnd(ws.length - 2)] += ',';
  let s = ws.join(' ');
  if (ctx.upper) { const c = cap(s); if (fits(c, ctx.set)) s = c; }
  if (ctx.period) s += '.';
  return s;
}

function buildPseudoSentences(ctx) {
  return fillTokens((out) => pseudoSentence(ctx, !out.length), ctx, { repeat: 12 });
}

// Echte Sätze aus SENTENCES, die komplett in die erlaubten Zeichen passen.
// extra: optionaler Generator für zusätzliche Sätze (Zahlen, Sonderzeichen), Anteil extraP.
function buildRealSentences(ctx, { extra = null, extraP = 0, preferSet = ctx.newSet, preferP = 0.7 } = {}) {
  const pool = cached(ctx, 'realPool', () => SENTENCES.filter((s) => fits(s, ctx.set)));
  const pref = pool.filter((s) => hasAny(s, preferSet));
  const rest = pool.filter((s) => !hasAny(s, preferSet));
  for (let attempt = 0; attempt < 8; attempt++) {
    const P = shuffle(pref);
    const R = shuffle(rest);
    const next = (out) => {
      // Der erste Satz enthält immer neue Tasten (falls es solche Sätze gibt).
      if (!out.length && P.length) return P.pop();
      if (extra && Math.random() < extraP) { const e = extra(ctx); if (e) return e; }
      if (P.length && (Math.random() < preferP || !R.length)) return P.pop();
      if (R.length) return R.pop();
      return extra ? extra(ctx) : pseudoSentence(ctx);
    };
    const t = fillTokens(next, ctx, { repeat: 8 });
    if (t.length >= ctx.min) return t;
  }
  return null;
}

function splitSentences(p) {
  const out = [];
  let start = 0;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c !== '.' && c !== '!' && c !== '?') continue;
    let j = i + 1;
    while (j < p.length && (p[j] === '"' || p[j] === "'" || p[j] === ')')) j++;
    if (j >= p.length) break;
    const afterNumber = c === '.' && isDigit(p[i - 1] || '');
    if (p[j] === ' ' && /[A-ZÄÖÜ"(0-9]/.test(p[j + 1] || '') && !afterNumber) {
      out.push(p.slice(start, j).trim());
      start = j + 1;
      i = j;
    }
  }
  if (start < p.length) out.push(p.slice(start).trim());
  return out.filter(Boolean);
}

// Ein zusammenhängender Ausschnitt aus einem Absatz, an Satzgrenzen geschnitten.
function paragraphExcerpt(ctx) {
  for (const p of shuffle(PARAGRAPHS.filter((x) => fits(x, ctx.set)))) {
    const sents = splitSentences(p);
    const starts = Math.random() < 0.6 ? [0, ...shuffle(sents.map((_, i) => i).slice(1))] : shuffle(sents.map((_, i) => i));
    for (const st of starts) {
      const out = [];
      let len = 0;
      for (let i = st; i < sents.length; i++) {
        const add = sents[i].length + (out.length ? 1 : 0);
        if (len + add > ctx.max) break;
        out.push(sents[i]);
        len += add;
        if (len >= ctx.L) break;
      }
      if (len >= ctx.min) return out.join(' ');
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Zahlen

function numIn(ctx, lo, hi) {
  const ok = (n) => fits(String(n), ctx.set);
  const isNew = (n) => hasAny(String(n), ctx.newSet);
  const wantNew = ctx.newKeys.some(isDigit) && Math.random() < 0.75;
  for (let t = 0; t < 60; t++) {
    const n = lo + rnd(hi - lo + 1);
    if (ok(n) && (!wantNew || isNew(n))) return n;
  }
  const cands = [];
  for (let n = lo; n <= hi; n++) if (ok(n)) cands.push(n);
  if (!cands.length) return null;
  const nw = cands.filter(isNew);
  return pick(wantNew && nw.length ? nw : cands);
}

function minuteStr(ctx) {
  for (let t = 0; t < 40; t++) {
    const s = String(rnd(60)).padStart(2, '0');
    if (fits(s, ctx.set) && (t > 20 || hasAny(s, ctx.newSet) || Math.random() < 0.5)) return s;
  }
  return null;
}

function numberToken(ctx) {
  const all = ctx.digits;
  const nw = all.filter((d) => ctx.newSet.has(d));
  if (!all.length) return null;
  const len = 2 + rnd(3);
  let s = '';
  for (let i = 0; i < len; i++) {
    let d = pick(nw.length && Math.random() < 0.6 ? nw : all);
    if (i === 0 && d === '0') d = pick(all.filter((x) => x !== '0')) || d;
    s += d;
  }
  if (nw.length && !hasAny(s, ctx.newSet)) s = s.slice(0, -1) + pick(nw);
  return s;
}

const range = (ctx, a, b) => numIn(ctx, a, b);
const times = (a, b) => (a === null || a === undefined ? null : a * b);

// Zahlen im Kontext (Wörter plus Zahlen).
const DIGIT_PHRASES = [
  (c) => J('um ', range(c, 1, 23), ' Uhr'),
  (c) => J('ab ', range(c, 1, 23), ' Uhr'),
  (c) => J(range(c, 1, 23), '.', minuteStr(c), ' Uhr'),
  (c) => J('am ', range(c, 1, 28), '.', range(c, 1, 12), '. um ', range(c, 1, 23), ' Uhr'),
  (c) => J(range(c, 2, 500), ' Euro'),
  (c) => J('Seite ', range(c, 1, 400)),
  (c) => J('Gleis ', range(c, 1, 15)),
  (c) => J('Zimmer ', range(c, 100, 450)),
  (c) => J(range(c, 2, 5000), ' Meter'),
  (c) => J(range(c, 2, 59), ' Minuten'),
  (c) => J('Bus ', range(c, 1, 199)),
  (c) => J('Platz ', range(c, 1, 40)),
  (c) => J('Klasse ', range(c, 1, 13)),
  (c) => J(range(c, 2, 30), ' Kinder'),
  (c) => J(range(c, 2, 40), ' Grad'),
  (c) => J('Nummer ', range(c, 1, 999)),
  (c) => J('im Jahr ', range(c, 1500, 2030)),
  (c) => J(range(c, 2, 100), ' Punkte'),
  (c) => J('Kapitel ', range(c, 1, 30)),
  (c) => J(range(c, 10, 1000), ' Gramm'),
  (c) => J('Linie ', range(c, 1, 50)),
  (c) => J(range(c, 2, 900), ' km'),
  (c) => J(range(c, 2, 31), ' Tage'),
  (c) => J(range(c, 2, 48), ' Stunden'),
  (c) => J('im ', range(c, 1, 20), '. Stock'),
  (c) => J(range(c, 2, 500), ' Seiten'),
  (c) => J('Aufgabe ', range(c, 1, 20)),
  (c) => J(range(c, 2, 35), ' Schüler'),
  (c) => J(range(c, 2, 12), ' Äpfel'),
];

const DIGIT_SENTENCES = [
  (c) => J('Wir treffen uns um ', range(c, 1, 23), ' Uhr am Bahnhof.'),
  (c) => J('Der Zug fährt um ', range(c, 1, 23), '.', minuteStr(c), ' Uhr ab.'),
  (c) => J('Das Buch hat ', range(c, 50, 500), ' Seiten.'),
  (c) => J('Am ', range(c, 1, 28), '.', range(c, 1, 12), '. hat sie Geburtstag.'),
  (c) => J('Unsere Klasse hat ', range(c, 15, 32), ' Schüler.'),
  (c) => J('Der Eintritt kostet ', range(c, 2, 40), ' Euro.'),
  (c) => J('Bis zum See sind es ', range(c, 2, 30), ' Kilometer.'),
  (c) => { const a = range(c, 1, 150); const b = a === null ? null : range(c, a + 1, a + 60); return J('Lies bitte Seite ', a, ' bis ', b, '.'); },
  (c) => J('Die Fahrt dauert ', range(c, 5, 55), ' Minuten.'),
  (c) => J('Das Spiel endet ', range(c, 0, 5), ' zu ', range(c, 0, 5), '.'),
  (c) => J('Heute sind es ', range(c, 2, 35), ' Grad.'),
  (c) => J('Der Bus ', range(c, 1, 199), ' kommt alle ', range(c, 5, 30), ' Minuten.'),
  (c) => J('Sie wohnt in der Gartenstraße ', range(c, 1, 150), '.'),
  (c) => J('Die Wohnung liegt im ', range(c, 1, 12), '. Stock.'),
  (c) => J('Wir brauchen ', range(c, 2, 12), ' Eier und ', range(c, 100, 500), ' Gramm Mehl.'),
  (c) => J('Das Paket wiegt ', range(c, 2, 30), ' Kilo.'),
  (c) => J('Der Film beginnt um ', range(c, 1, 23), '.', minuteStr(c), ' Uhr.'),
  (c) => J('Im Jahr ', range(c, 1500, 2030), ' wurde die Brücke gebaut.'),
  (c) => J('Mein Bruder ist ', range(c, 3, 19), ' Jahre alt.'),
  (c) => J('Im Regal stehen ', range(c, 20, 300), ' Bücher.'),
];

function fromTemplates(list) {
  return (ctx) => {
    for (let t = 0; t < 6; t++) {
      const s = pick(list)(ctx);
      if (s && fits(s, ctx.set)) return s;
    }
    return null;
  };
}
const digitPhrase = fromTemplates(DIGIT_PHRASES);
const digitSentence = fromTemplates(DIGIT_SENTENCES);

function digitDrillToken(ctx) {
  const nd = ctx.newKeys.filter(isDigit);
  if (!nd.length) return null;
  const r = Math.random();
  if (r < 0.55) return numberToken(ctx);
  if (r < 0.8) {
    const d = pick(nd);
    const a = anchorOf(d, ctx.set);
    if (a) return Math.random() < 0.5 ? a + d + a : d + a + d;
    return d + d + d;
  }
  return pick(nd) + pick(nd);
}

// ---------------------------------------------------------------------------
// Satzzeichen

const PUNCT_PHRASES = [
  'Was?', 'Wie bitte?', 'Na klar!', 'Achtung:', '(siehe oben)', '"Hallo"', "geht's", "gibt's", 'Super!',
  'Wirklich?', 'Warum?', 'Wann?', 'Ja!', 'Nein!', 'Hilfe!', 'Stopp!', 'Los!', 'Danke!', 'Bitte?', 'Hinweis:',
  'Tipp:', 'Beispiel:', 'Ort:', 'Zeit:', 'Datum:', '(bitte)', '(gerne)', '(Seite 3)', '(ca. 20 Minuten)',
  '"ja"', '"nein"', "Wie geht's?", "Gibt's das?", "hab's", "Na, wie war's?", 'erst; dann', 'Echt?', 'Toll!',
  'Genau!', 'Fertig!', 'Hallo!', 'Moment!', 'Wohin?', 'Woher?', 'Frage:', 'Antwort:', 'Ergebnis:', '(oben)',
  '(unten)', '(links)', '(rechts)', '"Weiter"', '"Start"', 'Wer? Wie? Was?', 'Klar; mach ich!',
];

function punctDecorate(ctx, w) {
  const P = (c) => ctx.set.has(c);
  const r = Math.random();
  if (r < 0.22) { const m = pick(['!', '?'].filter(P)); if (m) return cap(w) + m; }
  if (r < 0.36) { const m = pick([':', ';'].filter(P)); if (m) return w + m; }
  if (r < 0.52 && P('(') && P(')')) return '(' + w + ')';
  if (r < 0.66 && P('"')) return '"' + w + '"';
  if (r < 0.74 && P("'")) { const c = pick(CONTRACTIONS.filter((x) => fits(x, ctx.set))); if (c) return c; }
  return w;
}

const SHORT_WORDS = ['ja', 'so', 'da', 'wo', 'du', 'er', 'es', 'ob', 'na', 'oh', 'was', 'wer', 'wie', 'gut', 'nie', 'nun', 'wir', 'ihr'];

function punctDrillToken(ctx) {
  const P = (c) => ctx.newSet.has(c);
  const w = pick(SHORT_WORDS.filter((x) => fits(x, ctx.set))) || 'ja';
  const r = Math.random();
  if (r < 0.32) { const m = pick(['!', '?', ':', ';'].filter(P)); if (m) return w + m; }
  if (r < 0.62) {
    const pair = pick([['(', ')'], ['"', '"']].filter(([a, b]) => P(a) && P(b)));
    if (pair) return pair[0] + w + pair[1];
  }
  if (r < 0.7) { const c = pick(CONTRACTIONS.filter((x) => fits(x, ctx.set))); if (c) return c; }
  return pick(['?!', '!?', '()', '""', '::', ';;', "''", '!!', '??'].filter((x) => fits(x, ctx.set)));
}

// ---------------------------------------------------------------------------
// Sonderzeichen

const NAMES = ['Ali', 'Ben', 'Lea', 'Mia', 'Tom', 'Paul', 'Emma', 'Noah', 'Lina', 'Jonas', 'Ida', 'Finn'];
const FAMILY = ['Berg', 'Sommer', 'Winter', 'Klein', 'Roth', 'Kraus', 'Lang', 'Busch', 'Hahn', 'Vogel'];
const MAILS = ['lea', 'tom.berg', 'info', 'team', 'mia.sommer', 'kontakt', 'ben', 'klasse7b'];
const TAGS = ['ferien', 'sport', 'schule', 'sommer', 'musik', 'team', 'klassenfahrt', 'wandern'];
const HANDLES = ['lea', 'ben_', 'team', 'mia', 'finn'];

const SYMBOL_PATTERNS = [
  (c) => J(times(range(c, 1, 14), 5), ' % Rabatt'),
  (c) => { const a = range(c, 1, 9); const b = range(c, 1, 9); return J(a, '+', b, '=', a === null || b === null ? null : a + b); },
  (c) => J('Preis: ', range(c, 2, 99), ' €'),
  (c) => J(range(c, 1, 99), ',', range(c, 10, 99), ' €'),
  () => `${pick(MAILS)}@example.com`,
  () => { const a = pick(NAMES); let b = pick(NAMES); if (b === a) b = 'Sohn'; return `${a} & ${b}`; },
  () => { const a = pick(FAMILY); return `${a} & ${pick(FAMILY.filter((x) => x !== a).concat(['Sohn', 'Partner']))}`; },
  (c) => J('§ ', range(c, 1, 99)),
  () => `#${pick(TAGS)}`,
  () => '1/2 Liter',
  () => `${pick(['1/4', '3/4'])} Stunde`,
  (c) => { const a = range(c, 2, 9); const b = range(c, 2, 9); return J(a, '*', b, '=', a === null || b === null ? null : a * b); },
  (c) => J(range(c, 2, 99), ' $'),
  (c) => J(range(c, 30, 130), ' km/h'),
  () => '24/7',
  () => 'und/oder',
  (c) => J('x = ', range(c, 1, 20)),
  (c) => J(range(c, 5, 100), ' %'),
  () => `@${pick(HANDLES)}`,
  (c) => J('a + b = ', range(c, 2, 20)),
];

const SYMBOL_SENTENCES = [
  (c) => { const p = range(c, 10, 60); const q = p === null ? null : p + 10 + rnd(30); return J('Die Jacke kostet ', p, ' € statt ', q, ' €.'); },
  (c) => J('Heute gibt es ', times(range(c, 2, 10), 5), ' % Rabatt auf alle Schuhe.'),
  () => `Schreib mir an ${pick(MAILS)}@example.com, wenn du Fragen hast.`,
  (c) => { const a = range(c, 2, 40); const b = range(c, 2, 40); return J('Es gilt: ', a, ' + ', b, ' = ', a === null || b === null ? null : a + b, '.'); },
  () => `Die Werkstatt ${pick(FAMILY)} & Sohn hat heute geschlossen.`,
  (c) => J('Laut § ', range(c, 1, 20), ' der Hausordnung ist das nicht erlaubt.'),
  () => `Unser Hashtag für die Fahrt ist #${pick(TAGS)}.`,
  (c) => J('Nimm 1/2 Liter Milch und ', range(c, 2, 6), ' Eier.'),
  (c) => { const a = range(c, 2, 12); const b = range(c, 2, 12); return J('Rechne nach: ', a, ' * ', b, ' = ', a === null || b === null ? null : a * b, '.'); },
  (c) => J('In New York kostet ein Kaffee etwa ', range(c, 3, 7), ' $.'),
  (c) => J('Der Akku ist zu ', range(c, 5, 99), ' % geladen.'),
  () => 'In der Stadt gilt meist 50 km/h.',
  () => 'Die Hotline ist 24/7 erreichbar.',
  () => { const a = pick(NAMES); let b = pick(NAMES); if (a === b) b = 'Ida'; return `${a} & ${b} kommen heute später.`; },
  (c) => J('Das Ticket kostet ', range(c, 2, 30), ',', range(c, 10, 90), ' €.'),
];

const symbolPattern = fromTemplates(SYMBOL_PATTERNS);
const symbolSentence = fromTemplates(SYMBOL_SENTENCES);

function symbolDrillToken(ctx) {
  const L = () => pick([...'abcxyz'].filter((c) => ctx.set.has(c))) || 'a';
  const D = () => String(1 + rnd(9));
  const gens = [
    () => L() + '+' + L(), () => L() + '=' + D(), () => D() + '%', () => D() + '€', () => '#' + D(),
    () => D() + '/' + D(), () => L() + '*' + L(), () => '§' + D(), () => D() + '$', () => L() + '&' + L(),
    () => '@' + L() + L(),
  ];
  const pure = ['++', '+=', '**', '##', '//', '%%', '&&', '==', '§§', '€€', '$$', '@@', '*=', '/='];
  for (let t = 0; t < 8; t++) {
    const s = Math.random() < 0.3 ? pick(pure) : pick(gens)();
    if (s && fits(s, ctx.set) && hasAny(s, ctx.newSet)) return s;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Zusammenbau je Lektion

// Kurze Wendungen als Aufzählung: "um 12 Uhr, 25 Punkte, Seite 4."
function commaList(gen, ctx) {
  if (!ctx.comma || !ctx.period) return fillTokens(() => gen(ctx), ctx, { repeat: 3 });
  const t = fillTokens(() => { const p = gen(ctx); return p ? p + ',' : null; }, ctx, { repeat: 3 });
  return t ? t.slice(0, -1) + '.' : t;
}

function build(ctx) {
  const u = ctx.unit;
  const k = ctx.kind;
  if (k === 'info') return buildInfo(ctx);
  if (u === 22) {
    if (ctx.n === 3) {
      const special = new Set([...'0123456789!?:;"()\'@€+*#/&%§$=']);
      return buildRealSentences(ctx, { preferSet: special, preferP: 0.6, extra: symbolSentence, extraP: 0.1 }) || paragraphExcerpt(ctx);
    }
    return paragraphExcerpt(ctx) || buildRealSentences(ctx);
  }
  if (k === 'intro') return u === 16 ? buildShiftIntro(ctx) : buildIntro(ctx);
  if (k === 'drill') {
    if (u === 16) return buildShiftDrill(ctx);
    if (u === 18 || u === 19) return fillTokens(() => digitDrillToken(ctx), ctx);
    if (u === 20) return fillTokens(() => punctDrillToken(ctx), ctx);
    if (u === 21) return fillTokens(() => symbolDrillToken(ctx), ctx);
    return buildDrill(ctx);
  }
  if (k === 'combo') {
    if (u === 16) return buildShiftCombo(ctx);
    if (u === 18 || u === 19) return commaList(digitPhrase, ctx);
    if (u === 20) {
      const phr = PUNCT_PHRASES.filter((p) => fits(p, ctx.set));
      const words = shortWords(ctx, 2, 7, false);
      return fillTokens(() => (Math.random() < 0.6 ? pick(phr) : punctDecorate(ctx, pick(words) || 'ja')), ctx, { repeat: 3 });
    }
    if (u === 21) return commaList(symbolPattern, ctx);
    return buildCombo(ctx);
  }
  if (k === 'words') {
    if (u === 20) {
      const words = wordsForChars(ctx.set).filter((w) => w.length >= 2 && w.length <= 10);
      return fillTokens(() => punctDecorate(ctx, pick(words) || 'ja'), ctx, { repeat: 3 });
    }
    return buildWords(ctx);
  }
  if (k === 'sentences') {
    if (u <= 15) return buildPseudoSentences(ctx);
    if (u === 21) return buildRealSentences(ctx, { extra: symbolSentence, extraP: 0.45 });
    return buildRealSentences(ctx);
  }
  // test
  if (u <= 3) {
    const items = syllableItems(ctx);
    return fillTokens(() => {
      const r = Math.random();
      if (r < 0.3) return patternToken(ctx);
      return weighted(items);
    }, ctx, { repeat: 2 });
  }
  if (u <= 15) return buildPseudoSentences(ctx);
  if (u === 18 || u === 19) return buildRealSentences(ctx, { extra: digitSentence, extraP: 0.45 });
  if (u === 21) return buildRealSentences(ctx, { extra: symbolSentence, extraP: 0.4 });
  return buildRealSentences(ctx);
}

// Statistik für Tests (zählt Notlösungen und Fehler beim Erzeugen).
export const _debug = { fallbacks: 0, errors: 0, lastError: null };

export function textForLesson(lesson) {
  const l = typeof lesson === 'string' ? lessonById(lesson) : lesson;
  if (!l || !l.chars) return '';
  const ctx = makeCtx({
    chars: l.chars, newKeys: l.newKeys, length: l.length, kind: l.kind,
    unitIndex: l.unitIndex, n: l.n, id: l.id,
  });
  for (let attempt = 0; attempt < 30; attempt++) {
    let t = null;
    try {
      t = build(ctx);
    } catch (e) {
      _debug.errors += 1;
      _debug.lastError = e;
      t = null;
    }
    if (typeof t === 'string') t = t.replace(/ {2,}/g, ' ').trim();
    if (valid(t, ctx)) return t;
  }
  _debug.fallbacks += 1;
  return fallback(ctx);
}

// ---------------------------------------------------------------------------
// Schwächen-Training

function groupsForKey(k, set) {
  const out = [];
  const low = k.toLowerCase();
  if (k === 'q' && set.has('u')) {
    out.push('qu', 'qua', 'que', 'qui', 'aqu');
  } else if (k === 'c' && (set.has('h') || set.has('k'))) {
    out.push('ch', 'ck', 'ich', 'ach', 'ech', 'eck', 'ack');
  } else if (k === 'ß') {
    out.push('aß', 'uß', 'ieß', 'eiß', 'aße', 'ßt');
  } else if (isLower(k)) {
    out.push(k + k + k);
    const a = anchorOf(k, set);
    if (a) out.push(a + k + a, k + a + k);
  } else if (isUpper(k)) {
    if (set.has(low)) out.push(k + low, k + low + low);
  } else if (isDigit(k)) {
    out.push(k + k, k + k + k);
    const a = anchorOf(k, set);
    if (a) out.push(a + k + a);
  } else {
    const shorts = ['ja', 'so', 'da', 'wo', 'du', 'er', 'es'].filter((w) => fits(w, set));
    if (k === '(' || k === ')') {
      if (set.has('(') && set.has(')')) for (const w of shorts) out.push('(' + w + ')');
    } else if (k === '"' || k === "'") {
      for (const w of shorts) out.push(k + w + k);
    } else {
      for (const w of shorts) out.push(w + k);
      if (k !== ',' && k !== '.' && k !== '-') out.push(k + k);
    }
  }
  return out.filter((g) => g && fits(g, set));
}

export function weaknessDrill(keysStats, chars) {
  const set = toSet(chars);
  const list = weakestKeys(keysStats, 1000).filter((e) => e.ch.length === 1 && e.ch !== ' ' && set.has(e.ch));
  if (!list.length) return { keys: [], text: '' };
  let keys = list.filter((e) => e.misses > 0).slice(0, 5).map((e) => e.ch);
  if (!keys.length) keys = list.slice().sort((a, b) => b.msPer - a.msPer).slice(0, 3).map((e) => e.ch);
  const pool = wordsForChars(set).filter((w) => w.length <= 12);
  // Je Taste eigene Wörter und Gruppen; schwächere Tasten kommen öfter dran.
  const perKey = keys.map((k, i) => ({
    t: { words: pool.filter((w) => w.includes(k)), groups: groupsForKey(k, set) },
    w: keys.length - i + 1,
  })).filter((e) => e.t.words.length || e.t.groups.length);
  if (!perKey.length) return { keys, text: '' };

  const ctx = makeCtx({ chars: set, newKeys: keys.join(''), length: 220, kind: 'weakness', id: 'weak' });
  ctx.max = 250;
  ctx.min = 180;
  const next = () => {
    const e = weighted(perKey);
    const useWord = e.words.length && (!e.groups.length || Math.random() < 0.6);
    return useWord ? pick(e.words) : pick(e.groups);
  };
  for (let a = 0; a < 10; a++) {
    const text = fillTokens(next, ctx, { target: 220, repeat: 3 });
    if (text.length >= ctx.min && fits(text, set)) return { keys, text };
  }
  // Notlösung: nur Gruppen bzw. Dreiergruppen der Tasten
  const fb = fallback(ctx);
  return { keys, text: fits(fb, set) ? fb : '' };
}

// ---------------------------------------------------------------------------
// Texte für Tempotest, Zufallstext und Spiele

export function tempoText(seconds) {
  if (!PARAGRAPHS.length) return '';
  let sec = Number(seconds);
  if (!Number.isFinite(sec) || sec <= 0) sec = 60;
  sec = Math.min(sec, 3600);
  const need = Math.ceil(sec * 7.5);
  const parts = [];
  let len = 0;
  let last = null;
  while (len < need) {
    const order = shuffle(PARAGRAPHS);
    if (order.length > 1 && order[0] === last) order.push(order.shift());
    for (const p of order) {
      len += p.length + (parts.length ? 1 : 0);
      parts.push(p);
      last = p;
      if (len >= need) break;
    }
  }
  return parts.join(' ');
}

export function randomParagraph() {
  return PARAGRAPHS.length ? pick(PARAGRAPHS) : '';
}

export function gameWords(chars, count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (!n) return [];
  const set = toSet(chars);
  let pool = wordsForChars(set).filter((w) => w.length >= 3 && w.length <= 10);
  if (!pool.length) {
    const ctx = makeCtx({ chars: set, length: 100, id: 'game' });
    pool = pseudoWords(ctx, 30).filter((w) => fits(w, set));
  }
  if (!pool.length) return [];
  const out = [];
  while (out.length < n) {
    for (const w of shuffle(pool)) {
      if (out.length >= n) break;
      if (pool.length > 1 && out[out.length - 1] === w) continue;
      out.push(w);
    }
  }
  return out;
}

export function sprintText(chars) {
  const set = toSet(chars);
  const ctx = makeCtx({ chars: set, length: 230, kind: 'sprint', id: 'sprint' });
  ctx.min = 200;
  ctx.max = 260;
  const pool = SENTENCES.filter((s) => fits(s, set));
  if (pool.length) {
    for (let a = 0; a < 10; a++) {
      const P = shuffle(pool);
      const t = fillTokens(() => P.pop() || null, ctx, { repeat: 0 });
      if (t.length >= ctx.min && t.length <= ctx.max) return t;
    }
  }
  for (let a = 0; a < 10; a++) {
    const t = buildPseudoSentences(ctx);
    if (t && t.length >= ctx.min && t.length <= ctx.max && fits(t, set)) return t;
  }
  const words = wordsForChars(set);
  if (words.length) {
    const t = fillTokens(() => pick(words), ctx, { repeat: 3 });
    if (t.length >= ctx.min && fits(t, set)) return t;
  }
  const fb = fallback(ctx);
  return fits(fb, set) ? fb : '';
}
