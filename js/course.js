// Kursaufbau von Tippwerk: Einheiten (welche Tasten neu sind) und Lektionen (was geübt wird).
// Reine Daten und Hilfsfunktionen ohne DOM, damit auch Node-Tests das Modul laden können.

const HOME_ROW = 'asdfjklö';

// Ab dieser Einheit sind Großbuchstaben aller gelernten Buchstaben erlaubt.
const UPPER_FROM = 16;

const UNIT_DEFS = [
  {
    id: 'u00', title: 'Grundstellung', keys: '', kind: 'info', target: 0, label: '',
    intro: 'Setz dich aufrecht hin, die Füße stehen flach auf dem Boden. Leg die Finger locker auf A, S, D, F und J, K, L, Ö. Die Daumen ruhen über der Leertaste.',
  },
  {
    id: 'u01', title: 'F und J', keys: 'fj', kind: 'letters', target: 40, label: 'F und J',
    intro: 'Die Zeigefinger liegen auf F und J. Auf beiden Tasten spürst du eine kleine Erhebung, so findest du die Grundstellung ohne hinzusehen. Die Leertaste tippst du mit dem Daumen.',
  },
  {
    id: 'u02', title: 'D und K', keys: 'dk', kind: 'letters', target: 45, label: 'D und K',
    intro: 'D tippt der linke Mittelfinger, K der rechte. Beide liegen direkt neben den Zeigefingern, die auf F und J bleiben.',
  },
  {
    id: 'u03', title: 'S und L', keys: 'sl', kind: 'letters', target: 50, label: 'S und L',
    intro: 'S tippt der linke Ringfinger, L der rechte. Halte die anderen Finger dabei ruhig in der Grundstellung.',
  },
  {
    id: 'u04', title: 'A und Ö', keys: 'aö', kind: 'letters', target: 55, label: 'A und Ö',
    intro: 'A tippt der linke kleine Finger, Ö der rechte. Damit kennst du die ganze Grundreihe: A, S, D, F und J, K, L, Ö.',
  },
  {
    id: 'u05', title: 'G und H', keys: 'gh', kind: 'letters', target: 60, label: 'G und H',
    intro: 'G und H liegen in der Mitte. Der linke Zeigefinger streckt sich von F nach rechts zum G, der rechte von J nach links zum H. Danach gleich zurück.',
  },
  {
    id: 'u06', title: 'E und I', keys: 'ei', kind: 'letters', target: 65, label: 'E und I',
    intro: 'Der linke Mittelfinger streckt sich von D nach oben zum E, der rechte von K nach oben zum I. Danach geht der Finger sofort zurück.',
  },
  {
    id: 'u07', title: 'R und U', keys: 'ru', kind: 'letters', target: 70, label: 'R und U',
    intro: 'R und U tippen die Zeigefinger. Sie strecken sich von F und J nach oben und kehren gleich wieder zurück.',
  },
  {
    id: 'u08', title: 'T und Z', keys: 'tz', kind: 'letters', target: 75, label: 'T und Z',
    intro: 'Auch T und Z gehören den Zeigefingern: von F schräg nach rechts oben zum T, von J schräg nach links oben zum Z. Auf deutschen Tastaturen liegt Z in der oberen Reihe.',
  },
  {
    id: 'u09', title: 'W und O', keys: 'wo', kind: 'letters', target: 80, label: 'W und O',
    intro: 'W tippt der linke Ringfinger, O der rechte. Beide strecken sich von S und L nach oben.',
  },
  {
    id: 'u10', title: 'Q und P', keys: 'qp', kind: 'letters', target: 85, label: 'Q und P',
    intro: 'Q und P erreichen die kleinen Finger: links von A nach oben zum Q, rechts von Ö nach oben zum P.',
  },
  {
    id: 'u11', title: 'C und Komma', keys: 'c,', kind: 'letters', target: 90, label: 'C und Komma',
    intro: 'C tippt der linke Mittelfinger, das Komma der rechte. Beide Finger strecken sich von D und K nach unten.',
  },
  {
    id: 'u12', title: 'V und M', keys: 'vm', kind: 'letters', target: 95, label: 'V und M',
    intro: 'V und M gehören den Zeigefingern. Sie strecken sich von F und J nach unten.',
  },
  {
    id: 'u13', title: 'X und Punkt', keys: 'x.', kind: 'letters', target: 100, label: 'X und Punkt',
    intro: 'X tippt der linke Ringfinger, den Punkt der rechte. Beide strecken sich von S und L nach unten.',
  },
  {
    id: 'u14', title: 'Y und Bindestrich', keys: 'y-', kind: 'letters', target: 105, label: 'Y und Bindestrich',
    intro: 'Y tippt der linke kleine Finger, den Bindestrich der rechte kleine Finger. Beide strecken sich von A und Ö nach unten.',
  },
  {
    id: 'u15', title: 'B und N', keys: 'bn', kind: 'letters', target: 110, label: 'B und N',
    intro: 'B und N tippen die Zeigefinger: von F schräg nach rechts unten zum B, von J schräg nach links unten zum N. Danach kennst du alle Buchstaben.',
  },
  {
    id: 'u16', title: 'Großschreibung', keys: '', kind: 'shift', target: 100, label: 'Großbuchstaben',
    intro: 'Für einen Großbuchstaben hält der kleine Finger der anderen Hand die Umschalttaste. Buchstaben der linken Hand tippst du mit der rechten Umschalttaste, Buchstaben der rechten Hand mit der linken.',
  },
  {
    id: 'u17', title: 'Ä, Ü und ß', keys: 'äüß', kind: 'letters', target: 105, label: 'Ä, Ü und ß',
    intro: 'Ä, Ü und ß tippt der rechte kleine Finger. Ä liegt rechts neben Ö, Ü rechts neben P und ß oben in der Zahlenreihe neben der 0.',
  },
  {
    id: 'u18', title: 'Zahlen 1 bis 5', keys: '12345', kind: 'digits', target: 70, label: '1 bis 5',
    intro: 'Die Zahlen liegen in der obersten Reihe. 1 tippt der linke kleine Finger, 2 der Ringfinger, 3 der Mittelfinger, 4 und 5 der Zeigefinger.',
  },
  {
    id: 'u19', title: 'Zahlen 6 bis 0', keys: '67890', kind: 'digits', target: 75, label: '6 bis 0',
    intro: 'Die 6 tippt noch der linke Zeigefinger. 7 tippt der rechte Zeigefinger, 8 der Mittelfinger, 9 der Ringfinger und 0 der kleine Finger.',
  },
  {
    id: 'u20', title: 'Satzzeichen', keys: '!?:;"()\'', kind: 'punct', target: 80, label: 'Satzzeichen',
    intro: 'Diese Zeichen brauchen die Umschalttaste: ! liegt über der 1, " über der 2, ( und ) über 8 und 9, ? über dem ß. Doppelpunkt und Semikolon liegen über Punkt und Komma, der Apostroph über #.',
  },
  {
    id: 'u21', title: 'Sonderzeichen', keys: '@€+*#/&%§$=', kind: 'symbols', target: 60, label: 'Sonderzeichen',
    intro: '@ und € tippst du unter Windows mit AltGr, auf iPad und Mac mit der Wahltaste. + und # liegen rechts neben Ü und Ä, * mit Umschalt auf dem +. / & % § $ und = holst du mit Umschalt aus der Zahlenreihe.',
  },
  {
    id: 'u22', title: 'Abschluss', keys: '', kind: 'final', target: 140, label: '',
    intro: 'Zum Schluss kommen lange Texte mit allen Zeichen. Tippe gleichmäßig und ruhig, Genauigkeit geht vor Tempo.',
  },
];

// Zeichen, die bis einschließlich Einheit i erlaubt sind (immer mit Leerzeichen).
function cumulativeChars(i) {
  let s = '';
  for (let k = 1; k <= i && k < UNIT_DEFS.length; k++) s += UNIT_DEFS[k].keys;
  if (i >= UPPER_FROM) {
    // Großbuchstaben aller gelernten Buchstaben ('ß' hat keinen einfachen Großbuchstaben).
    let up = '';
    for (const c of s) if (/[a-zäöü]/.test(c)) up += c.toUpperCase();
    s += up;
  }
  return [...new Set(s + ' ')].join('');
}

const UPPER_LETTERS = (() => {
  let up = '';
  for (const c of cumulativeChars(UPPER_FROM)) if (c !== c.toLowerCase()) up += c;
  return up;
})();

export const UNITS = UNIT_DEFS.map((d, index) => ({
  id: d.id,
  index,
  title: d.title,
  keys: d.keys,
  kind: d.kind,
  intro: d.intro,
  target: d.target,
  chars: cumulativeChars(index),
}));

// Lektionsarten je Einheit (Reihenfolge verbindlich).
function planFor(index) {
  if (index === 0) return ['info'];
  if (index <= 3) return ['intro', 'drill', 'combo', 'test'];
  if (index === 18 || index === 19) return ['intro', 'drill', 'combo', 'test'];
  if (index === 21) return ['intro', 'drill', 'combo', 'sentences', 'test'];
  if (index === 22) return ['test', 'test', 'test'];
  return ['intro', 'drill', 'combo', 'words', 'sentences', 'test'];
}

const LENGTHS = { info: 30, intro: 50, drill: 70, combo: 90, words: 110, sentences: 140, test: 180 };
const TARGET_FACTOR = { intro: 0.8, drill: 0.9 };

function comboTitle(index) {
  if (index <= 3) return 'Kombinationen';
  if (index === 16) return 'Wortanfänge';
  if (index === 18 || index === 19) return 'Zahlen im Text';
  if (index === 20) return 'Wendungen';
  if (index === 21) return 'Typische Muster';
  return 'Silben';
}

function lessonTitle(def, index, kind, n) {
  switch (kind) {
    case 'info': return 'Grundstellung';
    case 'intro': return `Neu: ${def.label}`;
    case 'drill': return index === 16 ? 'Übung: Umschalttaste' : `Übung: ${def.label}`;
    case 'combo': return comboTitle(index);
    case 'words': return 'Wörter';
    case 'sentences': return 'Sätze';
    default:
      if (index === 22) return n === 3 ? 'Abschlusstest' : `Langer Text ${n}`;
      return 'Test';
  }
}

function newKeysFor(index) {
  if (index === 16) return UPPER_LETTERS;
  return UNIT_DEFS[index].keys;
}

export const LESSONS = (() => {
  const out = [];
  UNIT_DEFS.forEach((def, index) => {
    const unitChars = cumulativeChars(index);
    planFor(index).forEach((kind, i) => {
      const n = i + 1;
      const chars = kind === 'info' ? HOME_ROW + ' ' : unitChars;
      out.push({
        id: `${def.id}-${n}`,
        unit: def.id,
        unitIndex: index,
        index: out.length,
        n,
        kind,
        title: lessonTitle(def, index, kind, n),
        target: Math.round(def.target * (TARGET_FACTOR[kind] || 1)),
        length: index === 22 ? 450 : LENGTHS[kind],
        newKeys: kind === 'info' ? '' : newKeysFor(index),
        chars,
      });
    });
  });
  return out;
})();

const LESSON_MAP = new Map(LESSONS.map((l) => [l.id, l]));
const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));

export function lessonById(id) {
  return LESSON_MAP.get(id) || null;
}

export function nextLessonId(id) {
  const l = LESSON_MAP.get(id);
  if (!l) return null;
  const next = LESSONS[l.index + 1];
  return next ? next.id : null;
}

export function unitById(id) {
  return UNIT_MAP.get(id) || null;
}

// Alle bis einschließlich dieser Einheit erlaubten Zeichen (inkl. Leerzeichen).
// Akzeptiert die Nummer (0 bis 22) oder eine Einheiten-ID wie 'u05'.
export function charsUpToUnit(unitIndex) {
  let i = unitIndex;
  if (typeof i === 'string') {
    const u = UNIT_MAP.get(i);
    i = u ? u.index : Number(i);
  }
  i = Math.floor(Number(i));
  if (!Number.isFinite(i) || i < 0) i = 0;
  if (i > UNITS.length - 1) i = UNITS.length - 1;
  return UNITS[i].chars;
}

function starsOf(progress, id) {
  const p = progress && typeof progress === 'object' ? progress[id] : null;
  const s = p ? Number(p.stars) : 0;
  return Number.isFinite(s) ? s : 0;
}

function resolveLesson(lesson) {
  if (!lesson) return null;
  if (typeof lesson === 'string') return LESSON_MAP.get(lesson) || null;
  return LESSON_MAP.get(lesson.id) || null;
}

// Erste Lektion ist immer frei; sonst braucht die vorherige Lektion mindestens einen Stern.
export function isUnlocked(lesson, lessonsProgress, unlockAll = false) {
  const l = resolveLesson(lesson);
  if (!l) return false;
  if (unlockAll) return true;
  if (l.index === 0) return true;
  return starsOf(lessonsProgress, LESSONS[l.index - 1].id) >= 1;
}

// Erste freigeschaltete Lektion ohne Sterne, sonst die letzte Lektion.
export function currentLessonId(lessonsProgress, unlockAll = false) {
  for (const l of LESSONS) {
    if (starsOf(lessonsProgress, l.id) < 1 && isUnlocked(l, lessonsProgress, unlockAll)) return l.id;
  }
  return LESSONS[LESSONS.length - 1].id;
}
