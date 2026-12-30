// Prüft die Modulgrenzen von Tippwerk ohne Browser:
//  1. Jede import-Anweisung in js/**/*.js: Pfad relativ und mit .js, Zieldatei existiert,
//     jeder importierte Name wird dort wirklich exportiert (default/Namespace berücksichtigt).
//  2. Importierte, aber nie benutzte Namen (Warnung).
//  3. Exporte, die niemand importiert (Info).
//  4. Import-Zyklen (Warnung; in ES-Modulen erlaubt, aber TDZ-anfällig).
//
// Aufruf: node dev/check-imports.mjs   (Exit-Code 1 bei Fehlern)

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const JS = join(ROOT, 'js');
const rel = (p) => relative(ROOT, p).split(sep).join('/');

const errors = [];
const warnings = [];
const infos = [];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (name.endsWith('.js')) out.push(p);
  }
  return out.sort();
}

// Kommentare und String-/Template-Inhalte durch Leerzeichen ersetzen (Zeilen bleiben erhalten),
// damit Regexe weder in Kommentaren noch in Texten anschlagen. Import-Pfade werden vorher gelesen.
function blank(src, { keepStrings = false } = {}) {
  let out = '';
  let i = 0;
  const n = src.length;
  let prevSig = '';   // letztes signifikantes Zeichen (für Regex-Erkennung)
  const fill = (s) => s.replace(/[^\n]/g, ' ');
  // Template-Literale: Text wird geleert, ${ ... }-Ausdrücke bleiben Code (auch verschachtelt).
  let inTpl = false;
  const exprDepth = [];   // je offenem ${ die Zahl der darin geöffneten {
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (inTpl) {
      if (c === '\\') { out += keepStrings ? src.slice(i, i + 2) : fill(src.slice(i, i + 2)); i += 2; continue; }
      if (c === '`') { out += c; i += 1; inTpl = false; prevSig = c; continue; }
      if (c === '$' && d === '{') { out += '${'; i += 2; exprDepth.push(0); inTpl = false; prevSig = '{'; continue; }
      out += keepStrings || c === '\n' ? c : ' ';
      i += 1;
      continue;
    }
    if (c === '`') { out += c; i += 1; inTpl = true; continue; }
    if (exprDepth.length && (c === '{' || c === '}')) {
      const top = exprDepth.length - 1;
      if (c === '{') exprDepth[top] += 1;
      else if (exprDepth[top] === 0) { exprDepth.pop(); out += c; i += 1; inTpl = true; continue; }
      else exprDepth[top] -= 1;
    }
    if (c === '/' && d === '/') {
      const j = src.indexOf('\n', i);
      const end = j < 0 ? n : j;
      out += fill(src.slice(i, end));
      i = end;
      continue;
    }
    if (c === '/' && d === '*') {
      const j = src.indexOf('*/', i + 2);
      const end = j < 0 ? n : j + 2;
      out += fill(src.slice(i, end));
      i = end;
      continue;
    }
    if (c === '\'' || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c) {
        if (src[j] === '\\') j += 1;
        else if (src[j] === '\n') break;
        j += 1;
      }
      const end = Math.min(n, j + 1);
      out += keepStrings ? src.slice(i, end) : c + fill(src.slice(i + 1, end - 1)) + (end - 1 > i ? src[end - 1] : '');
      i = end;
      prevSig = c;
      continue;
    }
    // Regex-Literal: "/" nach Operator, Klammer, Komma, Zeilenanfang oder Schlüsselwort.
    if (c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(prevSig) || prevSig === '' || /\b(return|typeof|case|of|in)\s*$/.test(out.slice(-12)))) {
      let j = i + 1;
      let cls = false;
      while (j < n && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') cls = true;
        else if (src[j] === ']') cls = false;
        else if (src[j] === '/' && !cls) break;
        j += 1;
      }
      if (j < n && src[j] === '/') {
        j += 1;
        while (j < n && /[a-z]/i.test(src[j])) j += 1;
        out += '/' + fill(src.slice(i + 1, j));
        i = j;
        prevSig = '/';
        continue;
      }
    }
    out += c;
    if (!/\s/.test(c)) prevSig = c;
    i += 1;
  }
  return out;
}

const lineAt = (s, idx) => s.slice(0, idx).split('\n').length;

function parseSpecifiers(list) {
  // "a, b as c, default as d" -> [{imported, local}]
  return list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
    if (!m) return { imported: s, local: s, bad: true };
    return { imported: m[1], local: m[2] || m[1] };
  });
}

function parseModule(file) {
  const raw = readFileSync(file, 'utf8');
  const code = blank(raw);                       // ohne Kommentare/Strings: für Exporte und Nutzung
  const codeKeep = blank(raw, { keepStrings: true }); // ohne Kommentare, Strings erhalten: für Pfade
  const imports = [];
  const exports = new Set();
  const reexports = [];
  let hasDefault = false;

  // import ... from '...'  (auch mehrzeilig)
  const reImport = /(^|[;\n])\s*import\s+([^'";]*?)\s*from\s*(['"])([^'"]+)\3/g;
  let m;
  while ((m = reImport.exec(codeKeep))) {
    const clause = m[2].trim();
    const spec = m[4];
    const line = lineAt(codeKeep, m.index + m[0].indexOf('import'));
    const entry = { spec, line, named: [], def: null, ns: null, text: m[0].trim() };
    let rest = clause;
    const nsm = rest.match(/\*\s+as\s+([\w$]+)/);
    if (nsm) { entry.ns = nsm[1]; rest = rest.replace(nsm[0], ''); }
    const br = rest.match(/\{([\s\S]*)\}/);
    if (br) { entry.named = parseSpecifiers(br[1]); rest = rest.replace(br[0], ''); }
    const dm = rest.replace(/,/g, ' ').trim().match(/^([\w$]+)$/);
    if (dm) entry.def = dm[1];
    imports.push(entry);
  }
  // import '...';  (nur Seiteneffekt)
  const reSide = /(^|[;\n])\s*import\s*(['"])([^'"]+)\2/g;
  while ((m = reSide.exec(codeKeep))) {
    imports.push({ spec: m[3], line: lineAt(codeKeep, m.index + m[0].indexOf('import')), named: [], def: null, ns: null, side: true, text: m[0].trim() });
  }
  // dynamisches import('...')
  const reDyn = /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g;
  while ((m = reDyn.exec(codeKeep))) {
    imports.push({ spec: m[2], line: lineAt(codeKeep, m.index), named: [], def: null, ns: null, dynamic: true, text: m[0] });
  }

  // Exporte
  for (const mm of codeKeep.matchAll(/(^|[;\n])\s*export\s+(?:async\s+)?function\s*\*?\s*([\w$]+)/g)) exports.add(mm[2]);
  for (const mm of codeKeep.matchAll(/(^|[;\n])\s*export\s+class\s+([\w$]+)/g)) exports.add(mm[2]);
  for (const mm of codeKeep.matchAll(/(^|[;\n])\s*export\s+(?:const|let|var)\s+([\s\S]*?)(?==|;|\n)/g)) {
    const decl = mm[2].trim();
    if (decl.startsWith('{') || decl.startsWith('[')) {
      for (const id of decl.replace(/[{}[\]]/g, ' ').split(',')) {
        const nm = id.split(':').pop().trim().split(/\s/)[0];
        if (nm) exports.add(nm);
      }
    } else {
      const nm = decl.match(/^([\w$]+)/);
      if (nm) exports.add(nm[1]);
    }
  }
  for (const mm of codeKeep.matchAll(/(^|[;\n])\s*export\s+default\b/g)) { hasDefault = true; void mm; }
  for (const mm of codeKeep.matchAll(/(^|[;\n])\s*export\s*\{([^}]*)\}\s*(?:from\s*(['"])([^'"]+)\3)?/g)) {
    for (const s of parseSpecifiers(mm[2])) {
      if (s.local === 'default') hasDefault = true; else exports.add(s.local);
      if (mm[4]) reexports.push({ spec: mm[4], name: s.imported });
    }
  }
  for (const mm of codeKeep.matchAll(/(^|[;\n])\s*export\s*\*\s*(?:as\s+([\w$]+)\s*)?from\s*(['"])([^'"]+)\3/g)) {
    if (mm[2]) exports.add(mm[2]); else reexports.push({ spec: mm[4], star: true });
  }

  // Code ohne Import-Anweisungen (für "benutzt?")
  let body = code;
  for (const im of imports) if (!im.dynamic) body = body.replace(blank(im.text), ' ');
  return { file, raw, code, codeKeep, body, imports, exports, reexports, hasDefault };
}

/* ---------- 1. Imports auflösen ---------- */

const files = walk(JS);
const mods = new Map(files.map((f) => [f, parseModule(f)]));
const importedNames = new Map(files.map((f) => [f, new Set()]));   // Ziel -> genutzte Exportnamen
const graph = new Map(files.map((f) => [f, []]));

function resolveSpec(from, spec) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return { err: `Pfad "${spec}" ist nicht relativ (./ oder ../)` };
  if (!spec.endsWith('.js')) return { err: `Pfad "${spec}" endet nicht auf .js` };
  const target = resolve(dirname(from), spec);
  if (!existsSync(target)) return { err: `Datei "${spec}" existiert nicht (${rel(target)})` };
  // Groß-/Kleinschreibung exakt prüfen (Windows verzeiht sie, der Server nicht).
  const realName = readdirSync(dirname(target)).find((n) => n.toLowerCase() === target.split(sep).pop().toLowerCase());
  if (realName && realName !== target.split(sep).pop()) return { err: `Pfad "${spec}" weicht in der Schreibweise ab (Datei heißt ${realName})` };
  return { target };
}

for (const mod of mods.values()) {
  const where = rel(mod.file);
  for (const im of mod.imports) {
    const r = resolveSpec(mod.file, im.spec);
    if (r.err) { errors.push(`${where}:${im.line}: ${r.err}`); continue; }
    const tgt = mods.get(r.target);
    if (!tgt) { errors.push(`${where}:${im.line}: "${im.spec}" liegt außerhalb von js/`); continue; }
    graph.get(mod.file).push(r.target);
    for (const s of im.named) {
      if (s.bad) { errors.push(`${where}:${im.line}: unlesbarer Import "${s.imported}"`); continue; }
      if (s.imported === 'default') {
        if (!tgt.hasDefault) errors.push(`${where}:${im.line}: ${rel(tgt.file)} hat keinen default-Export`);
        continue;
      }
      importedNames.get(r.target).add(s.imported);
      if (!tgt.exports.has(s.imported)) {
        const near = [...tgt.exports].filter((e) => e.toLowerCase() === s.imported.toLowerCase());
        errors.push(`${where}:${im.line}: "${s.imported}" wird von ${rel(tgt.file)} nicht exportiert` +
          (near.length ? ` (gemeint: ${near.join(', ')}?)` : ` (vorhanden: ${[...tgt.exports].sort().join(', ') || 'keine'})`));
      }
    }
    if (im.def && !tgt.hasDefault) errors.push(`${where}:${im.line}: default-Import "${im.def}", aber ${rel(tgt.file)} hat keinen default-Export`);
    if (im.ns) for (const e of tgt.exports) importedNames.get(r.target).add(e);
  }
  for (const re of mod.reexports) {
    const r = resolveSpec(mod.file, re.spec);
    if (r.err) { errors.push(`${where}: Re-Export: ${r.err}`); continue; }
    const tgt = mods.get(r.target);
    if (tgt && re.name && !tgt.exports.has(re.name)) errors.push(`${where}: Re-Export "${re.name}" fehlt in ${rel(tgt.file)}`);
    if (tgt) for (const e of re.star ? tgt.exports : [re.name]) importedNames.get(r.target).add(e);
  }
}

/* ---------- 2. Unbenutzte Importe ---------- */

for (const mod of mods.values()) {
  for (const im of mod.imports) {
    const locals = [...im.named.map((s) => s.local), im.def, im.ns].filter(Boolean);
    for (const name of locals) {
      // Nicht als Eigenschaft (x.name), wohl aber nach Spread (...name).
      const re = new RegExp(`(^|[^\\w$.]|\\.\\.\\.)${name.replace(/\$/g, '\\$')}(?![\\w$])`);
      if (!re.test(mod.body)) warnings.push(`${rel(mod.file)}:${im.line}: "${name}" wird importiert, aber nicht benutzt`);
    }
  }
}

/* ---------- 3. Exporte ohne Nutzer ---------- */

for (const mod of mods.values()) {
  const used = importedNames.get(mod.file);
  for (const e of mod.exports) {
    if (used.has(e)) continue;
    if (e.startsWith('_')) continue;                       // bewusst nur für Tests
    infos.push(`${rel(mod.file)}: "${e}" wird exportiert, aber nirgends importiert`);
  }
}

/* ---------- 4. Zyklen ---------- */

{
  const state = new Map();
  const stack = [];
  const seen = new Set();
  const visit = (f) => {
    state.set(f, 1);
    stack.push(f);
    for (const t of graph.get(f) || []) {
      if (state.get(t) === 1) {
        const cyc = stack.slice(stack.indexOf(t)).concat(t).map(rel).join(' -> ');
        if (!seen.has(cyc)) { seen.add(cyc); warnings.push(`Import-Zyklus: ${cyc}`); }
      } else if (!state.get(t)) visit(t);
    }
    stack.pop();
    state.set(f, 2);
  };
  for (const f of files) if (!state.get(f)) visit(f);
}

/* ---------- 6. Einstieg erreichbar ---------- */

{
  const entry = join(JS, 'main.js');
  if (!mods.has(entry)) errors.push('js/main.js fehlt');
  else {
    const reach = new Set();
    const go = (f) => { if (reach.has(f)) return; reach.add(f); for (const t of graph.get(f) || []) go(t); };
    go(entry);
    for (const f of files) if (!reach.has(f)) infos.push(`${rel(f)} wird von js/main.js aus nicht geladen`);
  }
}

/* ---------- Ausgabe ---------- */

const totalImports = [...mods.values()].reduce((a, m) => a + m.imports.length, 0);
const totalNames = [...mods.values()].reduce((a, m) => a + m.imports.reduce((b, i) => b + i.named.length, 0), 0);
console.log(`Geprüft: ${files.length} Module, ${totalImports} import-Anweisungen, ${totalNames} importierte Namen.`);
for (const i of infos) console.log(`  Info: ${i}`);
for (const w of warnings) console.log(`  Warnung: ${w}`);
for (const e of errors) console.log(`  FEHLER: ${e}`);
if (errors.length) {
  console.log(`\n${errors.length} Fehler, ${warnings.length} Warnungen.`);
  process.exit(1);
}
console.log(`\nOK: keine Fehler, ${warnings.length} Warnungen, ${infos.length} Hinweise.`);
