// T6 interactions: every branch of a 1.21.1 useItemOn / useWithoutItem (git 52b2346) has a row in the task's interaction table, and the row
// names the 1.20.1 branch that keeps it.
//   node tools/port-helper/compare/interactions.mjs --owns-from <GATES.md> --table <port/notes/Tn/interactions.md>
//   node tools/port-helper/compare/interactions.mjs --list (--owns-from <GATES.md> | --all)   print the branch keys with their source lines
//   node tools/port-helper/compare/interactions.mjs --plant <table>     delete one row in a temp copy; prints PLANTED CAUGHT
//   node tools/port-helper/compare/interactions.mjs --control
//
// A branch is one `return` statement of the method, in order; its key is `<Class>.<method>#<n>` (n from 1, per method).
// A table row is a markdown table row:  | <key> | <upstream branch in words> | <port file>.java:<line> |
// The third cell must name a line of a Java file of the port that lies inside a method called `use(` (the merged 1.20.1 Block#use) or an
// override named like the upstream method; rows whose key matches no upstream branch (stale rows) and duplicate rows fail.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, javaList, lineOf, matchClose, maskJava, norm, ownedRels, ownsGlobs, parseArgs, plantEdit, portView, reportControl, repoRoot, rmDir, stripComments, tmpDir, upstreamView } from './lib.mjs';

const METHODS = ['useItemOn', 'useWithoutItem'];

export function branches(text, cls) {
  const src = stripComments(text);
  const masked = maskJava(src);
  const out = [];
  for (const method of METHODS) {
    const re = new RegExp(`\\b${method}\\s*\\(`, 'g');
    let m;
    while ((m = re.exec(masked))) {
      const close = matchClose(masked, m.index + m[0].length - 1);
      let j = close + 1;
      while (/\s/.test(masked[j])) j++;
      if (masked[j] !== '{') continue; // a call, not a declaration
      const end = matchClose(masked, j);
      let n = 0;
      const body = masked.slice(j, end);
      for (const r of body.matchAll(/\breturn\b[^;]*;/g)) {
        n++;
        const at = j + r.index;
        out.push({ key: `${cls}.${method}#${n}`, line: lineOf(src, at), snippet: src.slice(at, at + r[0].length).replace(/\s+/g, ' ') });
      }
    }
  }
  return out;
}

export function upstreamKeys(up, rels) {
  const all = [];
  for (const rel of rels) {
    const t = up.read(rel);
    if (t && /useItemOn|useWithoutItem/.test(t)) all.push(...branches(t, path.basename(rel, '.java')).map((b) => ({ ...b, rel })));
  }
  return all;
}

export function parseTable(text) {
  const rows = [];
  for (const line of norm(text).split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 5 || cells[0] !== '') continue;
    const key = cells[1].replace(/`/g, '');
    if (!/^[A-Za-z0-9_]+\.(useItemOn|useWithoutItem)#\d+$/.test(key)) continue;
    rows.push({ key, upstream: cells[2], port: cells[3].replace(/`/g, '') });
  }
  return rows;
}

function insideUse(port, ref) {
  const m = /^([A-Za-z0-9_]+\.java):(\d+)$/.exec(ref);
  if (!m) return `third cell "${ref}" is not <File>.java:<line>`;
  const files = port.list().filter((r) => r.endsWith(`/${m[1]}`));
  if (!files.length) return `${m[1]} is not in the port`;
  for (const f of files) {
    const src = stripComments(port.read(f));
    const masked = maskJava(src);
    const line = Number(m[2]);
    for (const mm of masked.matchAll(/\b(use|useItemOn|useWithoutItem)\s*\(/g)) {
      const close = matchClose(masked, mm.index + mm[0].length - 1);
      let j = close + 1;
      while (/\s/.test(masked[j] || '')) j++;
      if (masked[j] !== '{') continue;
      const end = matchClose(masked, j);
      if (line >= lineOf(src, j) && line <= lineOf(src, end)) return null;
    }
  }
  return `${m[1]}:${m[2]} lies in no use( method`;
}

export function check(up, port, rels, tableText, classesOnly) {
  const lines = [];
  const keys = upstreamKeys(up, rels).filter((b) => !classesOnly || classesOnly.has(b.key.split('.')[0]));
  if (!keys.length) return { lines, rows: 0, keys: 0 };
  if (tableText === null) { lines.push(`NO-TABLE ${keys.length} upstream branches need a table`); return { lines, rows: 0, keys: keys.length }; }
  const rows = parseTable(tableText);
  const seen = new Map();
  for (const r of rows) {
    if (seen.has(r.key)) lines.push(`DUPLICATE-ROW ${r.key}`);
    seen.set(r.key, r);
  }
  const want = new Set(keys.map((k) => k.key));
  for (const k of keys) {
    const r = seen.get(k.key);
    if (!r) { lines.push(`MISSING-ROW ${k.key} (line ${k.line}: ${k.snippet.slice(0, 80)})`); continue; }
    if (!r.upstream) lines.push(`EMPTY-CELL ${k.key}: upstream branch is empty`);
    const e = insideUse(port, r.port);
    if (e) lines.push(`BAD-PORT-BRANCH ${k.key}: ${e}`);
  }
  for (const k of seen.keys()) if (!want.has(k) && (!classesOnly || classesOnly.has(k.split('.')[0]) || !classesOnly.size)) {
    if (rels.some((rel) => path.basename(rel, '.java') === k.split('.')[0])) lines.push(`STALE-ROW ${k}`);
  }
  return { lines, rows: rows.length, keys: keys.length };
}

function cleanFixture() {
  // a canned two-class sample: a table that covers it, and a port file with a use( method
  return null;
}
void cleanFixture;

// Control: build a temp port with one real class and a table covering all its upstream branches, then delete a row.
export function controlCase() {
  const up = upstreamView();
  const rel = 'src/main/java/com/github/minecraftschurlimods/bibliocraft/util/block/BCFacingInteractibleBlock.java';
  const keys = upstreamKeys(up, [rel]);
  const root = tmpDir('t6-inter');
  try {
    const dst = path.join(root, 'forge', rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    // the port stand-in: a use( method whose lines the rows point at
    fs.writeFileSync(dst, 'class BCFacingInteractibleBlock {\n  Object use() {\n    return null;\n  }\n}\n');
    const rows = keys.map((k) => `| ${k.key} | ${k.snippet.slice(0, 40).replace(/\|/g, '/')} | BCFacingInteractibleBlock.java:3 |`);
    const table = `| key | upstream | port |\n|---|---|---|\n${rows.join('\n')}\n`;
    const port = portView(root);
    const clean = check(up, port, [rel], table);
    const cut = `| key | upstream | port |\n${rows.slice(1).join('\n')}\n`;
    const bad = check(up, port, [rel], cut);
    return ['a missing interaction row', keys.length > 1 && clean.lines.length === 0 && bad.lines.some((l) => l.startsWith('MISSING-ROW'))];
  } finally { rmDir(root); }
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['owns-from', 'table', 'plant', 'port-root']);
  if (a.flags.has('control')) return reportControl('interactions', [controlCase()]);
  const up = upstreamView();
  if (a.vals.plant) {
    const tp = path.resolve(repoRoot, a.vals.plant);
    if (!fs.existsSync(tp)) { console.log(`PLANT ERROR no table ${a.vals.plant}`); return 1; }
    const text = fs.readFileSync(tp, 'utf8');
    const rows = parseTable(text);
    if (rows.length < 2) { console.log('PLANT ERROR table holds fewer than two rows'); return 1; }
    const classes = new Set(rows.map((r) => r.key.split('.')[0]));
    const rels = javaList(up).filter((r) => classes.has(path.basename(r, '.java')));
    const port = portView(a.vals['port-root'] || undefined);
    const clean = check(up, port, rels, text, classes);
    const lines = norm(text).split('\n');
    const victim = lines.findIndex((l) => l.includes(`| ${rows[0].key} `) || l.includes(`|${rows[0].key}|`));
    lines.splice(victim, 1);
    const bad = check(up, port, rels, lines.join('\n'), classes);
    const ok = clean.lines.length === 0 && bad.lines.some((l) => l.startsWith('MISSING-ROW'));
    console.log(ok ? 'PLANTED CAUGHT' : 'PLANTED MISSED');
    return ok ? 0 : 1;
  }
  let rels;
  if (a.vals['owns-from']) rels = ownedRels(ownsGlobs(a.vals['owns-from']), javaList(up));
  else if (a.flags.has('all')) rels = javaList(up);
  else { console.log('usage: --owns-from <GATES.md> --table <file> | --list | --plant <table> | --control'); return 2; }
  if (a.flags.has('list')) { for (const k of upstreamKeys(up, rels)) console.log(`${k.key}\t${k.rel.split('/').pop()}:${k.line}\t${k.snippet}`); return 0; }
  const port = portView(a.vals['port-root'] || undefined);
  let table = null;
  if (a.vals.table) { const tp = path.resolve(repoRoot, a.vals.table); if (fs.existsSync(tp)) table = fs.readFileSync(tp, 'utf8'); }
  else if (!a.flags.has('all')) { console.log('--table <file> is required'); return 2; }
  const r = check(up, port, rels, table);
  return emit(r.lines, r.lines.length === 0, `INTERACTIONS OK ${r.rows} rows for ${r.keys} upstream branches`, 'INTERACTIONS');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
void reportControl;
